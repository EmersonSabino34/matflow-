"use client";

import { useRef, useState, useTransition } from "react";
import { ImagePlus, Loader2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { ActionState } from "@/lib/actions";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form";
import { Avatar } from "@/components/ui/primitives";

const ALLOWED = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX = 10 * 1024 * 1024;

export function Composer({
  academyId,
  userId,
  userName,
  isStaff,
  publish,
}: {
  academyId: string;
  userId: string;
  userName: string;
  isStaff: boolean;
  publish: (input: { body: string; mediaPaths: string[]; visibility: "academy" | "staff" }) => Promise<ActionState>;
}) {
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [visibility, setVisibility] = useState<"academy" | "staff">("academy");
  const [state, setState] = useState<ActionState>({ status: "idle" });
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  function addFiles(list: FileList | null) {
    if (!list) return;
    const next = [...files];
    for (const f of Array.from(list)) {
      if (!ALLOWED.includes(f.type)) {
        setState({ status: "error", message: "Use imagens JPG, PNG, WebP ou GIF." });
        continue;
      }
      if (f.size > MAX) {
        setState({ status: "error", message: "Cada imagem deve ter no máximo 10 MB." });
        continue;
      }
      if (next.length < 4) next.push(f);
    }
    setFiles(next);
  }

  function submit() {
    start(async () => {
      setState({ status: "idle" });
      const supabase = createClient();
      const paths: string[] = [];
      for (const f of files) {
        const ext = f.type === "image/png" ? "png" : f.type === "image/webp" ? "webp" : f.type === "image/gif" ? "gif" : "jpg";
        const path = `${academyId}/${userId}/${crypto.randomUUID()}.${ext}`;
        // Upload goes straight to storage; RLS only allows the user's own folder.
        const { error } = await supabase.storage.from("community").upload(path, f, { contentType: f.type });
        if (error) {
          setState({ status: "error", message: "Falha ao enviar imagem. Tente novamente." });
          if (paths.length) await supabase.storage.from("community").remove(paths);
          return;
        }
        paths.push(path);
      }
      const result = await publish({ body, mediaPaths: paths, visibility });
      setState(result);
      if (result.status === "success") {
        setBody("");
        setFiles([]);
      } else if (paths.length) {
        await supabase.storage.from("community").remove(paths);
      }
    });
  }

  return (
    <div className="rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-card">
      <div className="flex gap-3">
        <Avatar name={userName} size={40} />
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={5000}
          placeholder="Compartilhe um treino, uma conquista, um recado…"
          className="min-h-20 flex-1 resize-none bg-transparent text-sm outline-none placeholder:text-subtle"
        />
      </div>
      {files.length > 0 && (
        <div className="mt-3 grid grid-cols-4 gap-2 pl-13">
          {files.map((f, i) => (
            <div key={i} className="relative aspect-square overflow-hidden rounded-xl bg-surface-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={URL.createObjectURL(f)} alt="" className="size-full object-cover" />
              <button onClick={() => setFiles(files.filter((_, j) => j !== i))} className="absolute top-1 right-1 rounded-full bg-ink-950/70 p-1 text-white" aria-label="Remover imagem">
                <X className="size-3" />
              </button>
            </div>
          ))}
        </div>
      )}
      <div className="mt-3 flex items-center gap-2 border-t border-line pt-3">
        <input ref={input} type="file" accept={ALLOWED.join(",")} multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
        <Button variant="ghost" size="sm" onClick={() => input.current?.click()} disabled={files.length >= 4}>
          <ImagePlus className="size-4" /> Foto
        </Button>
        {isStaff && (
          <select value={visibility} onChange={(e) => setVisibility(e.target.value as "academy" | "staff")} className="h-8 rounded-lg border border-line bg-surface px-2 text-xs">
            <option value="academy">Toda a academia</option>
            <option value="staff">Somente equipe</option>
          </select>
        )}
        <Button size="sm" className="ml-auto" onClick={submit} disabled={pending || (!body.trim() && files.length === 0)}>
          {pending && <Loader2 className="size-4 animate-spin" />} Publicar
        </Button>
      </div>
      {files.length > 0 && <p className="mt-2 text-xs text-subtle">Publique fotos de outras pessoas apenas com autorização (especialmente de menores).</p>}
      <FormMessage state={state} className="mt-3" />
    </div>
  );
}
