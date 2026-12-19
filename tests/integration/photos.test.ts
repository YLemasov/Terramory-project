import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { addPhotos, deletePhoto, readPhoto } from "@/lib/server/photos";
import { updateMemory } from "@/lib/server/memories";
import { makeMemory, makeUser } from "../support/factories";

async function jpegWithGps() {
  const buf = await sharp({ create: { width: 800, height: 600, channels: 3, background: "#cc8844" } })
    .jpeg()
    .withExif({
      IFD0: { Make: "TestCam", Model: "X1" },
      IFD3: { GPSLatitudeRef: "N", GPSLatitude: "56/1 57/1 0/1", GPSLongitudeRef: "E", GPSLongitude: "24/1 6/1 0/1" },
    })
    .toBuffer();
  expect((await sharp(buf).metadata()).exif).toBeDefined();
  return new File([new Uint8Array(buf)], "holiday.jpg", { type: "image/jpeg" });
}

describe("photos", () => {
  it("strips EXIF/GPS metadata and re-encodes to WebP", async () => {
    const alice = await makeUser();
    const m = await makeMemory(alice);
    const [photo] = await addPhotos(m.id, alice, [await jpegWithGps()], ["Orange square"]);
    const stored = await readPhoto(photo.id, alice);
    const meta = await sharp(stored!.data).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.exif).toBeUndefined();
    expect(meta.xmp).toBeUndefined();
    expect(stored!.data.includes(Buffer.from("TestCam"))).toBe(false);
  });

  it("rejects non-images even if the MIME type claims JPEG", async () => {
    const alice = await makeUser();
    const m = await makeMemory(alice);
    const fake = new File([new TextEncoder().encode("<script>alert(1)</script>")], "x.jpg", { type: "image/jpeg" });
    await expect(addPhotos(m.id, alice, [fake])).rejects.toMatchObject({ code: "UNSUPPORTED_IMAGE" });
  });

  it("only the author can add or delete photos; private photos are not served to others", async () => {
    const alice = await makeUser();
    const bob = await makeUser();
    const m = await makeMemory(alice);
    await expect(addPhotos(m.id, bob, [await jpegWithGps()])).rejects.toMatchObject({ status: 403 });
    const [photo] = await addPhotos(m.id, alice, [await jpegWithGps()]);
    expect(await readPhoto(photo.id, bob)).not.toBeNull();

    await updateMemory(m.id, alice, { visibility: "PRIVATE" });
    expect(await readPhoto(photo.id, bob)).toBeNull();
    expect(await readPhoto(photo.id, null)).toBeNull();
    expect(await readPhoto(photo.id, alice)).not.toBeNull();

    await expect(deletePhoto(photo.id, bob)).rejects.toMatchObject({ status: 404 });
    await deletePhoto(photo.id, alice);
    expect(await readPhoto(photo.id, alice)).toBeNull();
  });

  it("limits the number of photos per memory", async () => {
    const alice = await makeUser();
    const m = await makeMemory(alice);
    const files = await Promise.all(Array.from({ length: 5 }, () => jpegWithGps()));
    await expect(addPhotos(m.id, alice, files)).rejects.toMatchObject({ code: "TOO_MANY_PHOTOS" });
  });
});
