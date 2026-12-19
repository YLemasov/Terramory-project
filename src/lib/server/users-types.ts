import type { z } from "zod";
import type { registerSchema } from "@/lib/validation";

export type RegisterInputType = z.infer<typeof registerSchema>;
