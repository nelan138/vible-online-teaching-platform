import { expect } from "vitest";

export const ORIGIN = new URL(process.env.E2E_BASE_URL ?? "http://localhost:3000").origin;

interface Res<T = unknown> {
  status: number;
  headers: Headers;
  body: T;
  bytes: Uint8Array;
}

/** A browser stand-in: keeps cookies per path and sends the headers the client adds. */
export class Client {
  private jar = new Map<string, { value: string; path: string }>();

  cookie(name: string) {
    return this.jar.get(name)?.value;
  }

  setCookie(name: string, value: string, path = "/") {
    this.jar.set(name, { value, path });
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async req<T = any>(
    method: string,
    path: string,
    opts: { json?: unknown; raw?: Uint8Array; headers?: Record<string, string>; csrf?: boolean } = {},
  ): Promise<Res<T>> {
    const headers: Record<string, string> = { ...opts.headers };
    if (opts.csrf !== false) {
      headers["X-Requested-With"] = "XMLHttpRequest";
      headers.Origin = ORIGIN;
    }
    const cookies = [...this.jar.entries()]
      .filter(([, c]) => path.startsWith(c.path))
      .map(([n, c]) => `${n}=${c.value}`);
    if (cookies.length) headers.Cookie = cookies.join("; ");
    let body: BodyInit | undefined;
    if (opts.json !== undefined) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(opts.json);
    } else if (opts.raw) {
      body = opts.raw as unknown as BodyInit;
    }
    const res = await fetch(ORIGIN + path, { method, headers, body, redirect: "manual" });
    for (const line of res.headers.getSetCookie()) {
      const [pair, ...attrs] = line.split(";").map((s) => s.trim());
      const eq = pair!.indexOf("=");
      const name = pair!.slice(0, eq);
      const value = pair!.slice(eq + 1);
      const attr = (k: string) => attrs.find((a) => a.toLowerCase().startsWith(`${k}=`))?.split("=")[1];
      if (attr("max-age") === "0" || value === "") this.jar.delete(name);
      else this.jar.set(name, { value, path: attr("path") ?? "/" });
    }
    const bytes = new Uint8Array(await res.arrayBuffer());
    let parsed: unknown = null;
    if (bytes.length && res.headers.get("content-type")?.includes("json")) {
      parsed = JSON.parse(new TextDecoder().decode(bytes));
    }
    return { status: res.status, headers: res.headers, body: parsed as T, bytes };
  }

  /** Uploads the raw bytes the way the real client will (ADR-004 section 1). */
  upload(method: "PUT", path: string, bytes: Uint8Array, name: string, type: string) {
    return this.req(method, path, {
      raw: bytes,
      headers: { "Content-Type": type, "X-File-Name": encodeURIComponent(name) },
    });
  }
}

export async function signUp(role: "teacher" | "student", tag: string) {
  const c = new Client();
  const run = crypto.randomUUID().slice(0, 12);
  const email = `${tag}-${run}@e2e.test`;
  const res = await c.req("POST", "/api/auth/register", {
    json: { email, password: "correct horse battery", role, name: `${tag} ${run}` },
  });
  expect(res.status).toBe(201);
  return { c, email, id: res.body.user.id as string };
}

export type Account = Awaited<ReturnType<typeof signUp>>;

export async function createCourse(owner: Client, name = "Software Engineering") {
  const created = await owner.req("POST", "/api/courses", { json: { name } });
  expect(created.status).toBe(201);
  const { id, inviteCode } = created.body as { id: string; inviteCode: string };
  return { owner, path: `/api/courses/${id}`, id, inviteCode };
}

export type TestCourse = Awaited<ReturnType<typeof createCourse>>;

export async function enroll(course: TestCourse, student: Account, status: "pending" | "approved" | "rejected" = "approved") {
  const request = await student.c.req("POST", "/api/enrollments", { json: { inviteCode: course.inviteCode } });
  expect(request.status).toBe(201);
  expect(request.body).toMatchObject({ status: "pending", enrolledAt: null, studentId: student.id });
  if (status === "pending") return;
  const decision = await course.owner.req("PATCH", `${course.path}/enrollments/${student.id}`, { json: { status } });
  expect(decision.status).toBe(200);
  expect(decision.body).toMatchObject({ status, enrolledAt: status === "approved" ? expect.any(String) : null });
}

export const dueDate = () => new Date(Date.now() + 86_400_000).toISOString();
