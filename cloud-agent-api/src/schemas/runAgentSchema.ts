import { z } from "zod";

const gitProviderEnum = z.enum(["github", "gitlab", "bitbucket", "azure_devops", "other"]);

function emptyToNull<T>(v: unknown): T | null {
  if (v === "" || v === undefined) return null;
  return v as T;
}

const promptImageSchema = z.object({
  data: z.string().min(1),
  dimension: z.object({
    width: z.number().finite().positive().max(16384),
    height: z.number().finite().positive().max(16384),
  }),
});

export const runAgentBodySchema = z.object({
  prompt: z.string().min(1, "El prompt es obligatorio"),
  /**
   * Vacío: el servidor resuelve rama existente vía GitHub + PAT.
   * Importante: el default debe ser "" — si fuera "main", al omitir la clave en JSON Cursor recibía main inexistente.
   */
  baseRef: z.string().default(""),
  /**
   * Solo GitHub + PAT: si la rama `main` no existe, créala; luego usa `main` como `ref` cuando corresponda.
   */
  createMainIfMissing: z.boolean().default(false),
  autoCreatePr: z.boolean(),
  branchName: z.string().nullable(),
  role: z.string().nullable(),
  repositoryUrl: z.preprocess(
    (v) => emptyToNull<string>(v),
    z.union([z.string().min(1), z.null()]).optional()
  ),
  gitProvider: z.preprocess(
    (v) => emptyToNull(v),
    gitProviderEnum.nullable().optional()
  ),
  gitAccessToken: z.preprocess(
    (v) => emptyToNull(v),
    z.string().nullable().optional()
  ),
  /** Hasta 5 imágenes raster en base64 (sin prefijo data:) para `prompt.images` de Cursor. */
  promptImages: z.array(promptImageSchema).max(5).optional(),
});

export type RunAgentBody = z.infer<typeof runAgentBodySchema>;
