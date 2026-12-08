import { describe, expect, test } from "bun:test";
import { parse } from "yaml";
import { validate } from "../src/validator";

const valid = `
publiccodeYmlVersion: "0"
name: Medusa
url: https://github.com/italia/developers.italia.it.git
platforms: [web]
developmentStatus: stable
softwareType: standalone/web
description:
  it:
    shortDescription: Un software di esempio per i test del validatore
    longDescription: >
      Descrizione lunga del software di esempio, abbastanza lunga da superare il minimo di
      centocinquanta caratteri richiesto dallo standard publiccode.yml per questo campo.
    features: [Una funzionalità]
legal:
  license: AGPL-3.0-or-later
maintenance:
  type: none
localisation:
  localisationReady: true
  availableLanguages: [it]
`;

describe("validate", () => {
  test("a valid file has no errors", () => {
    const r = validate(parse(valid));
    expect(r.errors).toEqual([]);
  });

  test("missing version stops validation like the parser", () => {
    const r = validate({ name: "x" });
    expect(r.errors.map((e) => e.key)).toEqual(["publiccodeYmlVersion"]);
  });

  test("custom formats are applied (SPDX license)", () => {
    const doc = parse(valid);
    doc.legal.license = "not-a-license";
    expect(validate(doc).errors.map((e) => e.key)).toContain("legal.license");
  });

  test("older versions produce the 'not the latest version' warning", () => {
    const doc = parse(valid);
    doc.publiccodeYmlVersion = "0.2";
    expect(validate(doc).warnings.map((w) => w.key)).toContain("publiccodeYmlVersion");
  });
});

// Rules added by libpubliccode v5.5 (publiccode.yml 0.8).
describe("libpubliccode rules", () => {
  const errorsOf = (patch: Record<string, unknown>) =>
    validate({ ...parse(valid), ...patch }).errors;
  const warningKeys = (patch: Record<string, unknown>) =>
    validate({ ...parse(valid), ...patch }).warnings.map((w) => w.key);

  test("URL schemes are case-insensitive and only http(s) is allowed", () => {
    expect(errorsOf({ logo: "FILE:///etc/logo.png" })).toEqual([
      expect.objectContaining({ key: "logo", description: "is a file:// URL. Only relative paths or HTTP(s) URLs allowed" }),
    ]);
    expect(errorsOf({ logo: "File:logo.png" }).map((e) => e.key)).toEqual(["logo"]);
    expect(errorsOf({ logo: "data:image/png;base64,AAAA" })).toEqual([
      expect.objectContaining({
        key: "logo",
        description: "has an unsupported URL scheme 'data'. Only relative paths or HTTP(s) URLs allowed",
      }),
    ]);
    expect(errorsOf({ logo: "ftp://example.org/logo.png" })[0]?.description).toContain("'ftp'");
    expect(errorsOf({ logo: "HTTPS://example.org/logo.png" })).toEqual([]);
    expect(errorsOf({ logo: "img/logo.png" })).toEqual([]);
  });

  test("JPEG screenshots are images", () => {
    const doc = parse(valid);
    doc.description.it.screenshots = ["img/a.jpeg", "img/b.webp", "img/c.avif"];
    expect(validate(doc).errors).toEqual([]);
    doc.description.it.screenshots = ["img/a.gif"];
    expect(validate(doc).errors.map((e) => e.key)).toEqual(["description.it.screenshots[0]"]);
  });

  test("0.8 deprecations are warnings", () => {
    expect(warningKeys({ isBasedOn: "https://github.com/italia/a.git" })).toContain("isBasedOn");
    expect(warningKeys({ isBasedOn: ["https://github.com/italia/a.git"] })).not.toContain("isBasedOn");
    expect(warningKeys({ usedBy: ["Comune di Roma"] })).toContain("usedBy");
    expect(warningKeys({ dependsOn: { open: [{ name: "PostgreSQL" }] } })).toContain("dependsOn.open");
    expect(warningKeys({ intendedAudience: { scope: ["culture", "government"] } })).toEqual(["intendedAudience.scope[1]"]);
    expect(warningKeys({ intendedAudience: { unsupportedCountries: ["us"] } })).toEqual([
      "intendedAudience.unsupportedCountries",
      "intendedAudience.unsupportedCountries[0]",
    ]);

    const doc = parse(valid);
    doc.description.it.videos = ["https://www.youtube.com/watch?v=RaHmGbBOP84"];
    expect(validate(doc).warnings.map((w) => w.key)).toEqual(["description.it.videos"]);
  });

  test("an empty IT.riuso.codiceIPA isn't checked (omitempty), an unknown one is an error", () => {
    const it = (codiceIPA: string) => ({ IT: { countryExtensionVersion: "1.0", riuso: { codiceIPA } } });
    expect(errorsOf(it(""))).toEqual([]);
    expect(errorsOf(it("not_a_code")).map((e) => e.key)).toEqual(["IT.riuso.codiceIPA"]);
  });

  test("phone numbers should be E.164", () => {
    const contacts = (phone: string) => ({
      maintenance: { type: "internal", contacts: [{ name: "Mario Rossi", phone }] },
    });
    expect(warningKeys(contacts("+390612345678"))).toEqual([]);
    expect(warningKeys(contacts("06 1234 5678"))).toEqual(["maintenance.contacts[0].phone"]);
  });
});
