import {deliverMail} from '../db/mailDelivery';
import {deliverUserMail} from '../db/userMail';
import {deliverFeedbackMail} from '../db/feedbackStore';
// Адрес сайта для ссылок в письмах: основной домен, а не workers.dev и не адрес, с которого пришёл запрос
const SITE_ORIGIN='https://daf-ru.com';
import {burstFromEnv,DEFAULT_TICK_TASKS,robotBusy,runBurst,runTick} from '../app/robotEngine';
import {limitsFromEnv} from '../db/robotRunStore';
import {checkProviderFor,checksBusy,checkTick} from '../app/checkEngine';
import {providerFor} from '../app/robotProvider';
import {loadPageUnits} from '../app/pageUnits';
/** Cloudflare Worker entry point for the vinext-starter template. */
import { handleImageOptimization, DEFAULT_DEVICE_SIZES, DEFAULT_IMAGE_SIZES } from "vinext/server/image-optimization";
import handler from "vinext/server/app-router-entry";

interface Env {
  MAILJET_API_KEY?:string;
  MAILJET_SECRET_KEY?:string;
  ROBOT_PROVIDER?:string;
  ROBOT_MOCK_DELAY_MS?:string;
  ROBOT_TICK_TASKS?:string;
  ASSETS: Fetcher;
  DB: D1Database;
  IMAGES: {
    input(stream: ReadableStream): {
      transform(options: Record<string, unknown>): {
        output(options: { format: string; quality: number }): Promise<{ response(): Response }>;
      };
    };
  };
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

// Image security config. SVG sources with .svg extension auto-skip the
// optimization endpoint on the client side (served directly, no proxy).
// To route SVGs through the optimizer (with security headers), set
// dangerouslyAllowSVG: true in next.config.js and uncomment below:
// const imageConfig: ImageConfig = { dangerouslyAllowSVG: true };

const worker = {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/_vinext/image") {
      const allowedWidths = [...DEFAULT_DEVICE_SIZES, ...DEFAULT_IMAGE_SIZES];
      return handleImageOptimization(request, {
        fetchAsset: (path) => env.ASSETS.fetch(new Request(new URL(path, request.url))),
        transformImage: async (body, { width, format, quality }) => {
          const result = await env.IMAGES.input(body).transform(width > 0 ? { width } : {}).output({ format, quality });
          return result.response();
        },
      }, allowedWidths);
    }

    const response=await handler.fetch(request, env, ctx);
    // частые опросы экрана Робота письма не доставляют (их доставляет Cron раз в минуту): иначе каждый опрос читал бы очередь писем
    if((url.pathname.startsWith('/api/')&&!url.pathname.startsWith('/api/robot'))||url.pathname==='/translation-map'||url.pathname==='/')ctx.waitUntil(deliverMail(env.DB,env,SITE_ORIGIN).catch(()=>console.error('Mail queue unavailable')).then(()=>deliverUserMail(env.DB,env,SITE_ORIGIN)).catch(()=>console.error('User mail queue unavailable')).then(()=>deliverFeedbackMail(env.DB,env,SITE_ORIGIN)).catch(()=>console.error('Feedback mail queue unavailable')));
    return response;
  },
  // Cron: двигает запуски переков (волны заданий) даже когда экран /robot закрыт
  async scheduled(_event: unknown, env: Env, ctx: ExecutionContext): Promise<void> {
    const origin = SITE_ORIGIN;
    const load = (tractate: string, page: string) => loadPageUnits(env.DB, tractate, page, (path) => env.ASSETS.fetch(new Request(new URL(path, origin))));
    ctx.waitUntil(deliverMail(env.DB,env,origin).catch(()=>console.error('Mail queue unavailable')));
    // Cron срабатывает раз в минуту; внутри минуты проход повторяется (по умолчанию 5 раз с интервалом 10 с), пока есть что двигать
    const vars = env as unknown as Record<string, unknown>, burst = burstFromEnv(vars);
    const configured = Number(env.ROBOT_TICK_TASKS) || DEFAULT_TICK_TASKS, tasksPerTick = (burst.passes ?? 1) > 1 ? Math.min(configured, 20) : configured; // в минуте несколько проходов: на каждый меньше заданий, общий предел внешних запросов тот же
    ctx.waitUntil(runBurst(async (now) => {
      await checkTick(env.DB, { provider: checkProviderFor(vars), load, now }).catch((error) => console.error('Check cron tick failed', error instanceof Error ? error.message : 'unknown'));
      await runTick(env.DB, { provider: providerFor(vars), load, now, tasksPerTick, limits: limitsFromEnv(vars) }).catch((error) => console.error('Robot cron tick failed', error instanceof Error ? error.message : 'unknown'));
    }, async () => (await robotBusy(env.DB)) || (await checksBusy(env.DB)), burst).then(() => undefined).catch((error) => console.error('Cron burst failed', error instanceof Error ? error.message : 'unknown')));
  },
};

export default worker;
