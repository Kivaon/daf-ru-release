import { handleBot } from '../../../../robotBotHandler';
export const POST = (request: Request) => handleBot(request, 'submit');
