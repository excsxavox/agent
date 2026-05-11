import { z } from "zod";

export const verifyGithubBodySchema = z.object({
  repositoryUrl: z.string().min(1, "Indica la URL del repositorio"),
  gitAccessToken: z.string().min(1, "Indica el PAT para comprobar el acceso"),
  branch: z.string().optional().default(""),
});

export type VerifyGithubBody = z.infer<typeof verifyGithubBodySchema>;
