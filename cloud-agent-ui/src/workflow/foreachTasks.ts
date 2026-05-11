/** Extrae ítems de lista desde el contexto (p. ej. salida del bloc de tareas normalizado). */
export function parseForeachTasksFromContext(markdown: string, maxItems = 40): string[] {
  const lines = markdown.split(/\r?\n/);
  const tasks: string[] = [];
  const numbered = /^\s*(\d+)\.\s+(.+)$/;
  const bullet = /^\s*[-*]\s+(.+)$/;

  for (const line of lines) {
    const nm = line.match(numbered);
    if (nm) {
      const t = (nm[2] ?? "").trim();
      if (t) tasks.push(t);
      continue;
    }
    const bm = line.match(bullet);
    if (bm) {
      const t = (bm[1] ?? "").trim();
      if (t) tasks.push(t);
    }
  }

  const seen = new Set<string>();
  const deduped: string[] = [];
  for (const t of tasks) {
    const k = t.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    deduped.push(t);
  }
  return deduped.slice(0, maxItems);
}

export function buildForeachIterationBlock(index1: number, total: number, taskText: string): string {
  const t = taskText.trim();
  return (
    `--- Foreach: tarea ${index1} de ${total} (en esta vuelta prioriza solo esta entrega; el resto del contexto del flujo sigue aplicando) ---\n\n` +
    (t || "(ítem vacío)")
  );
}
