"use client";
import { useState } from "react";
import Pipeline from "./Pipeline";

type Catalog = { name: string; label: string; pages: string[] }[];

export default function RobotClient({ catalog, initialTractate, initialPerek }: { catalog: Catalog; initialTractate?: string; initialPerek?: number }) {
  const [tractate, setTractate] = useState(catalog.find((t) => t.name === initialTractate)?.name ?? catalog.find((t) => t.name === "Arakhin")?.name ?? catalog[0].name);
  return <main className="robotPage">
    <p><a href="/">← К листу</a></p>
    <h1>Робот: переводы для ChatGPT</h1>
    <p><label>Трактат <select value={tractate} onChange={(event) => setTractate(event.target.value)}>{catalog.map((t) => <option key={t.name} value={t.name}>{t.label}</option>)}</select></label></p>
    <Pipeline initialPerek={initialPerek} tractate={tractate} onTractate={setTractate} labels={Object.fromEntries(catalog.map((t) => [t.name, t.label]))} />
  </main>;
}
