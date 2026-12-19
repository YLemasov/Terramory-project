"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import { api, ApiClientError } from "@/lib/api-client";
import { ACCEPTED_IMAGE_TYPES, CATEGORIES, LIMITS } from "@/lib/constants";
import { formatCoords } from "@/lib/geo";
import { todayISO } from "@/lib/format";
import type { GeoResult, MemoryDTO } from "@/lib/types";
import { Alert, Button, Field, inputClass } from "@/components/ui/primitives";
import { IconCamera, IconClose, IconGlobe, IconLock, IconPin } from "@/components/ui/icons";

export interface LatLng {
  lat: number;
  lng: number;
}

interface Props {
  mode: "create" | "edit";
  initial?: MemoryDTO;
  location: LatLng;
  geocodingConfigured: boolean;
  /** Optional element rendered under the location summary (e.g. a mini map picker). */
  locationPicker?: React.ReactNode;
  onSaved: (memory: MemoryDTO) => void;
  onCancel?: () => void;
}

interface NewPhoto {
  file: File;
  preview: string;
  alt: string;
}

export function MemoryForm({ mode, initial, location, geocodingConfigured, locationPicker, onSaved, onCancel }: Props) {
  const t = useT();
  const uid = useId();
  const id = (name: string) => `${uid}-${name}`;
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [eventDate, setEventDate] = useState(initial?.eventDate ?? todayISO());
  const [category, setCategory] = useState(initial?.category ?? "");
  const [address, setAddress] = useState(initial?.address ?? "");
  const [addressTouched, setAddressTouched] = useState(mode === "edit");
  const [visibility, setVisibility] = useState(initial?.visibility ?? "PRIVATE");
  const [precision, setPrecision] = useState(initial?.locationPrecision ?? "EXACT");
  const [existingPhotos, setExistingPhotos] = useState(initial?.photos ?? []);
  const [photos, setPhotos] = useState<NewPhoto[]>([]);
  const [lookup, setLookup] = useState<{ state: "idle" | "loading" | "done" | "error"; message?: string; place?: string }>({ state: "idle" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const firstLocation = useRef(true);

  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  // Reverse-geocode the chosen point through our backend.
  useEffect(() => {
    if (mode === "edit" && firstLocation.current) {
      firstLocation.current = false;
      return;
    }
    firstLocation.current = false;
    if (!geocodingConfigured) return;
    const ctrl = new AbortController();
    const timer = window.setTimeout(async () => {
      setLookup({ state: "loading" });
      try {
        const res = await api<{ result: GeoResult }>(`/api/geocode/reverse?lat=${location.lat}&lon=${location.lng}`, { signal: ctrl.signal });
        setLookup({ state: "done", place: res.result.label });
        if (!addressTouched) setAddress(res.result.label);
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        setLookup({
          state: "error",
          message: err instanceof ApiClientError && err.code === "NO_RESULTS" ? t("memory.form.noAddress") : err instanceof Error ? t.message(err.message) : t("memory.form.lookupFailed"),
        });
      }
    }, 450);
    return () => {
      ctrl.abort();
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.lat, location.lng, geocodingConfigured]);

  useEffect(() => () => photos.forEach((p) => URL.revokeObjectURL(p.preview)), [photos]);

  const photoSlots = LIMITS.photosPerMemory - existingPhotos.length - photos.length;

  function addFiles(list: FileList | null) {
    if (!list) return;
    const accepted: NewPhoto[] = [];
    const problems: string[] = [];
    for (const file of Array.from(list).slice(0, Math.max(0, photoSlots))) {
      if (!(ACCEPTED_IMAGE_TYPES as readonly string[]).includes(file.type)) problems.push(t("memory.form.unsupportedFormat", { name: file.name }));
      else if (file.size > LIMITS.photoMaxBytes) problems.push(t("memory.form.tooLarge", { name: file.name, size: LIMITS.photoMaxBytes / 1024 / 1024 }));
      else accepted.push({ file, preview: URL.createObjectURL(file), alt: "" });
    }
    if (list.length > photoSlots) problems.push(t("memory.form.tooManyPhotos", { count: LIMITS.photosPerMemory }));
    setErrors((e) => ({ ...e, photos: problems.join(". ") }));
    setPhotos((p) => [...p, ...accepted]);
  }

  async function removeExisting(photoId: string) {
    if (!window.confirm(t("memory.form.removePhotoConfirm"))) return;
    try {
      await api(`/api/photos/${photoId}`, { method: "DELETE" });
      setExistingPhotos((p) => p.filter((x) => x.id !== photoId));
    } catch (err) {
      setFormError(err instanceof ApiClientError ? t.message(err.message) : t("memory.form.removePhotoFailed"));
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const local: Record<string, string> = {};
    if (!title.trim()) local.title = t("memory.form.titleRequired");
    if (!description.trim()) local.description = t("memory.form.storyRequired");
    if (!category) local.category = t("validation.chooseCategory");
    if (!eventDate) local.eventDate = t("memory.form.dateRequired");
    setErrors(local);
    if (Object.keys(local).length) return;

    setSaving(true);
    const payload = {
      title,
      description,
      eventDate,
      category,
      address: address.trim() || null,
      latitude: location.lat,
      longitude: location.lng,
      visibility,
      locationPrecision: precision,
    };
    let saved: MemoryDTO;
    try {
      const res =
        mode === "create"
          ? await api<{ memory: MemoryDTO }>("/api/memories", { method: "POST", json: payload })
          : await api<{ memory: MemoryDTO }>(`/api/memories/${initial!.id}`, { method: "PATCH", json: payload });
      saved = res.memory;
    } catch (err) {
      setSaving(false);
      if (err instanceof ApiClientError) {
        if (err.fields) setErrors(Object.fromEntries(Object.entries(err.fields).map(([k, v]) => [k, t.message(v)])));
        setFormError(err.status === 401 ? t("memory.form.sessionExpired") : t.message(err.message));
      } else setFormError(t("memory.form.saveFailed"));
      return;
    }

    if (photos.length) {
      const fd = new FormData();
      photos.forEach((p) => {
        fd.append("photos", p.file);
        fd.append("alt", p.alt);
      });
      try {
        await api(`/api/memories/${saved.id}/photos`, { method: "POST", body: fd });
        const res = await api<{ memory: MemoryDTO }>(`/api/memories/${saved.id}`);
        saved = res.memory;
      } catch (err) {
        setSaving(false);
        setFormError(t("memory.form.photosFailed", { error: err instanceof Error ? t.message(err.message) : t("memory.form.unknownError") }));
        setPhotos([]);
        onSaved(saved);
        return;
      }
    }
    setSaving(false);
    onSaved(saved);
  }

  const invalid = (name: string) => (errors[name] ? { "aria-invalid": true, "aria-describedby": `${id(name)}-error` } : {});

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <div className="rounded-xl border border-line bg-surface-2 p-3 text-sm">
        <p className="flex items-center gap-2 font-medium text-ink">
          <IconPin className="size-4 text-accent" /> {formatCoords(location.lat, location.lng)}
        </p>
        <p className="mt-1 text-xs text-muted" aria-live="polite">
          {!geocodingConfigured && t("memory.form.geocodingOff")}
          {lookup.state === "loading" && t("memory.form.lookingUp")}
          {lookup.state === "done" && lookup.place}
          {lookup.state === "error" && lookup.message}
          {geocodingConfigured && lookup.state === "idle" && (locationPicker ? t("memory.form.dragPin") : t("memory.form.clickOrDrag"))}
        </p>
        {locationPicker && <div className="mt-3">{locationPicker}</div>}
      </div>

      <Field label={t("validation.fields.title")} htmlFor={id("title")} error={errors.title}>
        <input ref={titleRef} id={id("title")} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={LIMITS.titleMax} className={inputClass} placeholder={t("memory.form.titlePlaceholder")} required {...invalid("title")} />
      </Field>

      <Field label={t("memory.form.storyLabel")} htmlFor={id("description")} error={errors.description} hint={`${description.length}/${LIMITS.descriptionMax}`}>
        <textarea
          id={id("description")}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={LIMITS.descriptionMax}
          rows={6}
          className={`${inputClass} resize-y`}
          placeholder={t("memory.form.storyPlaceholder")}
          required
          {...invalid("description")}
        />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("memory.form.dateLabel")} htmlFor={id("eventDate")} error={errors.eventDate}>
          <input id={id("eventDate")} type="date" value={eventDate} max={todayISO()} min="1900-01-01" onChange={(e) => setEventDate(e.target.value)} className={inputClass} required {...invalid("eventDate")} />
        </Field>
        <Field label={t("memory.form.addressLabel")} htmlFor={id("address")} error={errors.address}>
          <input
            id={id("address")}
            value={address}
            onChange={(e) => {
              setAddress(e.target.value);
              setAddressTouched(true);
            }}
            maxLength={LIMITS.addressMax}
            className={inputClass}
            placeholder={t("memory.form.optional")}
          />
        </Field>
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-ink-soft">{t("memory.form.category")}</legend>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-describedby={errors.category ? `${id("category")}-error` : undefined}>
          {CATEGORIES.map((c) => (
            <label
              key={c.id}
              className={`flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--focus)] ${
                category === c.id ? "border-accent bg-accent-soft text-ink" : "border-line bg-surface text-ink-soft hover:bg-surface-2"
              }`}
            >
              <input type="radio" name={id("category")} value={c.id} checked={category === c.id} onChange={() => setCategory(c.id)} className="sr-only" />
              <span className="size-2 rounded-full" style={{ background: c.color }} aria-hidden />
              {t(`catalog.categories.${c.id}`)}
            </label>
          ))}
        </div>
        {errors.category && <p id={`${id("category")}-error`} role="alert" className="mt-1.5 text-sm text-danger">{errors.category}</p>}
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-ink-soft">{t("memory.form.photos")} <span className="font-normal text-muted">{t("memory.form.photosOptional", { count: LIMITS.photosPerMemory })}</span></legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {existingPhotos.map((p) => (
            <div key={p.id} className="relative aspect-square overflow-hidden rounded-xl bg-surface-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt={p.alt} className="size-full object-cover" />
              <button type="button" onClick={() => removeExisting(p.id)} aria-label={t("memory.form.removePhoto")} className="absolute right-1 top-1 grid size-7 place-items-center rounded-full bg-black/60 text-white hover:bg-black/80">
                <IconClose className="size-4" />
              </button>
            </div>
          ))}
          {photos.map((p, i) => (
            <div key={p.preview} className="space-y-1">
              <div className="relative aspect-square overflow-hidden rounded-xl bg-surface-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.preview} alt={p.alt || t("memory.form.selectedPhoto", { n: i + 1 })} className="size-full object-cover" />
                <button
                  type="button"
                  onClick={() => setPhotos((list) => list.filter((x) => x !== p))}
                  aria-label={t("memory.form.removeSelectedPhoto", { n: i + 1 })}
                  className="absolute right-1 top-1 grid size-7 place-items-center rounded-full bg-black/60 text-white hover:bg-black/80"
                >
                  <IconClose className="size-4" />
                </button>
              </div>
              <input
                aria-label={t("memory.form.photoAltLabel", { n: i + 1 })}
                placeholder={t("memory.form.photoAltPlaceholder")}
                value={p.alt}
                maxLength={200}
                onChange={(e) => setPhotos((list) => list.map((x) => (x === p ? { ...x, alt: e.target.value } : x)))}
                className="w-full rounded-lg border border-line bg-surface px-2 py-1 text-xs"
              />
            </div>
          ))}
          {photoSlots > 0 && (
            <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-line text-sm text-muted transition hover:border-accent hover:text-accent has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--focus)]">
              <IconCamera className="size-6" />
              {t("memory.form.addPhoto")}
              <input type="file" accept={ACCEPTED_IMAGE_TYPES.join(",")} multiple className="sr-only" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
            </label>
          )}
        </div>
        <p className="mt-1.5 text-xs text-muted">{t("memory.form.photoHint", { size: LIMITS.photoMaxBytes / 1024 / 1024 })}</p>
        {errors.photos && <p role="alert" className="mt-1 text-sm text-danger">{errors.photos}</p>}
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-medium text-ink-soft">{t("memory.form.whoCanSee")}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {[
            { v: "PRIVATE", icon: <IconLock className="size-4" />, title: t("memory.form.onlyMe"), text: t("memory.form.onlyMeText") },
            { v: "PUBLIC", icon: <IconGlobe className="size-4" />, title: t("memory.form.everyone"), text: t("memory.form.everyoneText") },
          ].map((o) => (
            <label key={o.v} className={`flex cursor-pointer gap-2.5 rounded-xl border p-3 transition has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--focus)] ${visibility === o.v ? "border-accent bg-accent-soft/60" : "border-line hover:bg-surface-2"}`}>
              <input type="radio" name={id("visibility")} value={o.v} checked={visibility === o.v} onChange={() => setVisibility(o.v)} className="sr-only" />
              <span className="mt-0.5 text-accent">{o.icon}</span>
              <span>
                <span className="block text-sm font-medium text-ink">{o.title}</span>
                <span className="block text-xs text-muted">{o.text}</span>
              </span>
            </label>
          ))}
        </div>
        <label className="mt-1 flex cursor-pointer items-start gap-2.5 rounded-xl p-1 text-sm">
          <input type="checkbox" checked={precision === "APPROXIMATE"} onChange={(e) => setPrecision(e.target.checked ? "APPROXIMATE" : "EXACT")} className="mt-0.5 size-4 accent-[var(--accent)]" />
          <span>
            <span className="font-medium text-ink">{t("memory.form.hideExact")}</span>
            <span className="block text-xs text-muted">{t("memory.form.hideExactText")}</span>
          </span>
        </label>
      </fieldset>

      {formError && <Alert>{formError}</Alert>}

      <div className="sticky bottom-0 -mx-1 flex justify-end gap-2 bg-gradient-to-t from-surface via-surface to-transparent px-1 pb-1 pt-4">
        {onCancel && (
          <Button variant="ghost" onClick={onCancel} disabled={saving}>
            {t("common.cancel")}
          </Button>
        )}
        <Button type="submit" disabled={saving}>
          {saving ? t("common.saving") : mode === "create" ? t("memory.form.saveMemory") : t("memory.form.saveChanges")}
        </Button>
      </div>
    </form>
  );
}
