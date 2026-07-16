import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type NewUserInput = {
  nome: string;
  email: string;
  password: string;
  role: "loja" | "motorista" | "admin";
  loja_id?: string | null;
  motorista_id?: string | null;
};

type AdminCheckClient = {
  rpc: (fn: "has_role", args: { _user_id: string; _role: "admin" | "loja" | "motorista" }) =>
    Promise<{ data: boolean | null; error: { message: string } | null }>;
};

async function assertAdmin(supabase: unknown, userId: string) {
  const client = supabase as AdminCheckClient;
  const { data, error } = await client.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Forbidden: admin only");
}

export const listUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: roles, error: rolesErr } = await supabaseAdmin
      .from("user_roles")
      .select("user_id, role, loja_id, motorista_id, created_at")
      .order("created_at", { ascending: false });
    if (rolesErr) throw new Error(rolesErr.message);

    const { data: profiles } = await supabaseAdmin
      .from("profiles")
      .select("id, nome, email");
    const pMap = new Map((profiles ?? []).map((p) => [p.id, p]));

    return (roles ?? []).map((r) => ({
      user_id: r.user_id,
      role: r.role as "admin" | "loja" | "motorista",
      loja_id: r.loja_id,
      motorista_id: r.motorista_id,
      created_at: r.created_at,
      nome: pMap.get(r.user_id)?.nome ?? null,
      email: pMap.get(r.user_id)?.email ?? null,
    }));
  });

export const createUserAsAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: NewUserInput) => {
    if (!input?.email || !input?.password || !input?.nome || !input?.role) {
      throw new Error("Nome, e-mail, senha e tipo são obrigatórios");
    }
    if (input.password.length < 6) throw new Error("Senha mínima de 6 caracteres");
    if (!["admin", "loja", "motorista"].includes(input.role)) throw new Error("Tipo inválido");
    return input;
  })
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { nome: data.nome },
    });
    if (error) throw new Error(error.message);
    const newUserId = created.user!.id;

    // Ensure profile row (trigger should create it, but upsert to be safe)
    await supabaseAdmin.from("profiles").upsert({
      id: newUserId,
      nome: data.nome,
      email: data.email,
    });

    const { error: roleErr } = await supabaseAdmin.from("user_roles").insert({
      user_id: newUserId,
      role: data.role,
      loja_id: data.role === "loja" ? data.loja_id ?? null : null,
      motorista_id: data.role === "motorista" ? data.motorista_id ?? null : null,
    });
    if (roleErr) {
      await supabaseAdmin.auth.admin.deleteUser(newUserId);
      throw new Error(roleErr.message);
    }

    return { user_id: newUserId };
  });

export const deleteUserAsAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { user_id: string }) => {
    if (!input?.user_id) throw new Error("user_id obrigatório");
    return input;
  })
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    if (data.user_id === context.userId) throw new Error("Você não pode excluir a si mesmo.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.user_id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
