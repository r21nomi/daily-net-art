import { z } from "zod";

const databaseSchema = z.object({ DATABASE_URL: z.string().min(1) });
const adminSchema = z.object({
  ADMIN_PASSWORD: z.string().min(12),
  SESSION_SECRET: z.string().min(32),
});

function read<T extends z.ZodType>(schema: T): z.infer<T> {
  const result = schema.safeParse(process.env);
  if (result.success) return result.data;
  // Names and rules only; never the values.
  const problems = result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join(", ");
  throw new Error(`Invalid environment variables (see .env.example): ${problems}`);
}

export const databaseEnv = () => read(databaseSchema);
export const adminEnv = () => read(adminSchema);
