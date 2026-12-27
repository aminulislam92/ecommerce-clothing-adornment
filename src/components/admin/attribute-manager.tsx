"use client";

import { useState, useTransition } from "react";
import { ArrowLeft, ArrowRight, Check, Pencil, Plus, X } from "lucide-react";
import { toast } from "sonner";
import {
  addAttributeValue,
  deleteAttribute,
  deleteAttributeValue,
  reorderAttributeValues,
  saveAttribute,
  updateAttributeValue,
} from "@/actions/admin/attributes";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/admin/native-select";
import { ImageUploader } from "@/components/admin/image-uploader";
import { ConfirmDelete } from "@/components/admin/confirm-delete";

type Kind = "TEXT" | "COLOR" | "IMAGE";
export type AttrValue = {
  id: string;
  value: string;
  hex: string | null;
  image: string | null;
  used: number;
};
export type AttrRow = {
  id: string;
  name: string;
  slug: string;
  kind: Kind;
  products: number;
  values: AttrValue[];
};

export const KIND_LABEL: Record<Kind, string> = {
  TEXT: "বোতাম (লেখা)",
  COLOR: "রঙের গোল সোয়াচ",
  IMAGE: "ছোট ছবি",
};

/** দোকানে যেমন দেখাবে — রঙ/ছবি/লেখা */
export function Swatch({
  kind,
  value,
  className,
}: {
  kind: Kind;
  value: Pick<AttrValue, "value" | "hex" | "image">;
  className?: string;
}) {
  if (kind === "COLOR" && value.hex)
    return (
      <span
        aria-hidden
        className={cn(
          "inline-block size-4 shrink-0 rounded-full border border-black/15",
          className,
        )}
        style={{ backgroundColor: value.hex }}
      />
    );
  if (kind === "IMAGE" && value.image)
    // eslint-disable-next-line @next/next/no-img-element
    return (
      <img
        src={value.image}
        alt=""
        className={cn("size-5 shrink-0 rounded object-cover", className)}
      />
    );
  return null;
}

export function AttributeManager({ attributes }: { attributes: AttrRow[] }) {
  return (
    <div className="grid gap-4">
      <NewAttribute />
      {attributes.length === 0 ? (
        <p className="text-muted-foreground rounded-xl border border-dashed p-10 text-center text-sm">
          এখনো কোনো অ্যাট্রিবিউট নেই। উপরে প্রথমটা যোগ করুন — যেমন &ldquo;সাইজ&rdquo;।
        </p>
      ) : (
        attributes.map((a) => <AttributeCard key={a.id} attr={a} />)
      )}
    </div>
  );
}

function NewAttribute() {
  const [name, setName] = useState("");
  const [kind, setKind] = useState<Kind>("TEXT");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <form
      className="bg-background grid gap-3 rounded-xl border p-4 sm:grid-cols-[1fr_200px_auto] sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await saveAttribute(null, { name, kind });
          if (r.ok) {
            setName("");
            setError(undefined);
            toast.success(r.message);
          } else {
            setError(r.fieldErrors?.name?.[0] ?? r.fieldErrors?.slug?.[0] ?? r.error);
          }
        });
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="na-name">নতুন অ্যাট্রিবিউট</Label>
        <Input
          id="na-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="যেমন: কাপড়, ওজন, ঝুল"
          aria-invalid={!!error}
          className="h-10"
        />
        {error ? <p className="text-destructive text-sm">{error}</p> : null}
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="na-kind">দোকানে দেখাবে</Label>
        <NativeSelect
          id="na-kind"
          value={kind}
          onChange={(e) => setKind(e.target.value as Kind)}
          className="h-10"
        >
          {(Object.keys(KIND_LABEL) as Kind[]).map((k) => (
            <option key={k} value={k}>
              {KIND_LABEL[k]}
            </option>
          ))}
        </NativeSelect>
      </div>
      <Button type="submit" disabled={pending || !name.trim()} className="h-10">
        <Plus /> যোগ করুন
      </Button>
    </form>
  );
}

function AttributeCard({ attr }: { attr: AttrRow }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(attr.name);
  const [kind, setKind] = useState<Kind>(attr.kind);
  const [order, setOrder] = useState(attr.values.map((v) => v.id));
  const [pending, start] = useTransition();
  // সার্ভার থেকে নতুন মান এলে ক্রমের তালিকাও নতুন
  const ids = attr.values.map((v) => v.id).join(",");
  const [seen, setSeen] = useState(ids);
  if (seen !== ids) {
    setSeen(ids);
    setOrder(attr.values.map((v) => v.id));
  }
  const byId = new Map(attr.values.map((v) => [v.id, v]));
  const values = order.map((id) => byId.get(id)).filter(Boolean) as AttrValue[];

  const move = (i: number, dir: -1 | 1) => {
    const next = [...order];
    [next[i], next[i + dir]] = [next[i + dir]!, next[i]!];
    setOrder(next);
    start(async () => {
      const r = await reorderAttributeValues(attr.id, next);
      if (!r.ok) toast.error(r.error);
    });
  };

  return (
    <section
      className="bg-background grid gap-4 rounded-xl border p-4"
      aria-labelledby={`attr-${attr.id}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        {editing ? (
          <form
            className="grid flex-1 gap-2 sm:grid-cols-[1fr_200px_auto]"
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const r = await saveAttribute(attr.id, { name, kind });
                if (r.ok) {
                  setEditing(false);
                  toast.success(r.message);
                } else toast.error(r.fieldErrors?.name?.[0] ?? r.error);
              });
            }}
          >
            <Input
              aria-label="অ্যাট্রিবিউটের নাম"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-9"
            />
            <NativeSelect
              aria-label="দোকানে দেখাবে"
              value={kind}
              onChange={(e) => setKind(e.target.value as Kind)}
              className="h-9"
            >
              {(Object.keys(KIND_LABEL) as Kind[]).map((k) => (
                <option key={k} value={k}>
                  {KIND_LABEL[k]}
                </option>
              ))}
            </NativeSelect>
            <div className="flex gap-1">
              <Button type="submit" size="sm" disabled={pending}>
                সেভ
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>
                বাদ
              </Button>
            </div>
          </form>
        ) : (
          <div>
            <h2 id={`attr-${attr.id}`} className="font-semibold">
              {attr.name}
            </h2>
            <p className="text-muted-foreground text-sm">
              {KIND_LABEL[attr.kind]} ·{" "}
              {attr.products ? `${attr.products}টি পণ্যে` : "কোনো পণ্যে নেই"}
            </p>
          </div>
        )}
        {!editing ? (
          <div className="flex items-center gap-1">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setEditing(true)}
              aria-label={`${attr.name} এডিট`}
            >
              <Pencil /> এডিট
            </Button>
            {attr.products === 0 ? (
              <ConfirmDelete
                title={`"${attr.name}" মুছবেন?`}
                description="এর সব মানও মুছে যাবে।"
                action={() => deleteAttribute(attr.id)}
              />
            ) : null}
          </div>
        ) : null}
      </div>

      {values.length ? (
        <ul className="flex flex-wrap gap-2" aria-label={`${attr.name}-এর মান`}>
          {values.map((v, i) => (
            <ValueChip
              key={v.id}
              kind={attr.kind}
              value={v}
              first={i === 0}
              last={i === values.length - 1}
              onMove={(dir) => move(i, dir)}
            />
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground text-sm">এখনো কোনো মান নেই</p>
      )}
      <AddValue attrId={attr.id} kind={attr.kind} />
    </section>
  );
}

function ValueChip({
  kind,
  value,
  first,
  last,
  onMove,
}: {
  kind: Kind;
  value: AttrValue;
  first: boolean;
  last: boolean;
  onMove: (dir: -1 | 1) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(value.value);
  const [hex, setHex] = useState(value.hex ?? "#888888");
  const [image, setImage] = useState(value.image ?? "");
  const [pending, start] = useTransition();

  if (editing)
    return (
      <li className="bg-shelf flex flex-wrap items-center gap-2 rounded-lg border p-2">
        <Input
          aria-label="মান"
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="h-8 w-36"
        />
        {kind === "COLOR" ? (
          <input
            type="color"
            aria-label="রঙ"
            value={hex}
            onChange={(e) => setHex(e.target.value)}
            className="h-8 w-10 cursor-pointer rounded border"
          />
        ) : null}
        {kind === "IMAGE" ? (
          <ImageUploader label={image ? "ছবি বদলান" : "ছবি"} onUploaded={setImage} />
        ) : null}
        <Button
          type="button"
          size="icon-sm"
          aria-label="সেভ"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await updateAttributeValue(value.id, {
                value: text,
                hex: kind === "COLOR" ? hex : "",
                image: kind === "IMAGE" ? image : "",
              });
              if (r.ok) {
                setEditing(false);
                toast.success(r.message);
              } else toast.error(r.fieldErrors?.value?.[0] ?? r.fieldErrors?.hex?.[0] ?? r.error);
            })
          }
        >
          <Check />
        </Button>
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          aria-label="বাদ দিন"
          onClick={() => setEditing(false)}
        >
          <X />
        </Button>
      </li>
    );

  return (
    <li className="flex items-center gap-1 rounded-full border py-1 pr-1 pl-2.5 text-sm">
      <Swatch kind={kind} value={value} />
      <span>{value.value}</span>
      {value.used ? (
        <span className="text-muted-foreground text-xs" title="কতগুলো ভ্যারিয়েন্টে আছে">
          ({value.used.toLocaleString("bn-BD")})
        </span>
      ) : null}
      <span className="ml-0.5 flex">
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          aria-label={`${value.value} আগে নিন`}
          disabled={first}
          onClick={() => onMove(-1)}
        >
          <ArrowLeft />
        </Button>
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          aria-label={`${value.value} পরে নিন`}
          disabled={last}
          onClick={() => onMove(1)}
        >
          <ArrowRight />
        </Button>
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          aria-label={`${value.value} এডিট`}
          onClick={() => setEditing(true)}
        >
          <Pencil />
        </Button>
        {value.used === 0 ? (
          <Button
            type="button"
            size="icon-xs"
            variant="ghost"
            aria-label={`${value.value} মুছুন`}
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await deleteAttributeValue(value.id);
                if (r.ok) toast.success(r.message);
                else toast.error(r.error);
              })
            }
          >
            <X className="text-destructive" />
          </Button>
        ) : null}
      </span>
    </li>
  );
}

function AddValue({ attrId, kind }: { attrId: string; kind: Kind }) {
  const [text, setText] = useState("");
  const [hex, setHex] = useState("#888888");
  const [image, setImage] = useState("");
  const [pending, start] = useTransition();
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        // কমা দিয়ে একসাথে কয়েকটা: "S, M, L"
        const parts = text
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean);
        if (!parts.length) return;
        start(async () => {
          let added = 0;
          for (const value of parts) {
            const r = await addAttributeValue(attrId, {
              value,
              hex: kind === "COLOR" && parts.length === 1 ? hex : "",
              image: kind === "IMAGE" && parts.length === 1 ? image : "",
            });
            if (r.ok) added++;
            else toast.error(r.fieldErrors?.value?.[0] ?? r.error);
          }
          if (added) {
            setText("");
            setImage("");
            toast.success(`${added.toLocaleString("bn-BD")}টি মান যোগ হয়েছে`);
          }
        });
      }}
    >
      <Input
        aria-label="নতুন মান"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={kind === "COLOR" ? "যেমন: লাল" : "নতুন মান — কমা দিয়ে কয়েকটা: S, M, L"}
        className="h-9 w-64 max-w-full"
      />
      {kind === "COLOR" ? (
        <input
          type="color"
          aria-label="রঙ"
          value={hex}
          onChange={(e) => setHex(e.target.value)}
          className="h-9 w-11 cursor-pointer rounded border"
        />
      ) : null}
      {kind === "IMAGE" ? (
        <ImageUploader label={image ? "ছবি ✓" : "ছবি"} onUploaded={setImage} />
      ) : null}
      <Button type="submit" size="sm" variant="outline" disabled={pending || !text.trim()}>
        <Plus /> মান যোগ
      </Button>
    </form>
  );
}
