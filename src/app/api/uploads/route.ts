import { supabaseAdmin } from "@/lib/supabase-admin";
import { getShop } from "@/lib/shop";
import { TYPES, MAX_FILES, MAX_BYTES } from "@/lib/files";
import { authClient } from "@/lib/auth";

// Returns one-time upload links, so large files go straight to private storage. Login required.
export async function POST(req: Request) {
  const who = (await (await authClient()).auth.getUser()).data.user;
  if (!who) return Response.json({ error: "Please log in to place an order." }, { status: 401 });
  const b = await req.json().catch(() => null);
  const files: { type: string; size: number }[] = Array.isArray(b?.files) ? b.files : [];
  if (!files.length || files.length > MAX_FILES || files.some(f => !TYPES[f?.type] || !(f.size > 0 && f.size <= MAX_BYTES)))
    return Response.json({ error: "Choose up to 5 PDF, JPG or PNG files, 20 MB each." }, { status: 400 });
  if (!(await getShop()).open) return Response.json({ error: "Orders are closed right now." }, { status: 403 });

  const folder = crypto.randomUUID();
  const bucket = supabaseAdmin().storage.from("order-files");
  const links = [];
  for (const f of files) {
    const { data, error } = await bucket.createSignedUploadUrl(`${folder}/${crypto.randomUUID()}.${TYPES[f.type]}`);
    if (error) return Response.json({ error: "Upload could not start. Try again." }, { status: 500 });
    links.push({ path: data.path, token: data.token });
  }
  return Response.json({ links });
}
