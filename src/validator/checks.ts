// The libpubliccode (formerly publiccode-parser-go) rules that aren't
// expressed in the JSON Schema: deprecation warnings and the code checks of
// validateFieldsV0 (fields.go) that don't need the network, as with
// DisableNetwork: true.
import oembedSchemes from "../../data/vocab/oembed-schemes.json";
import { goParseRequestURI } from "./goUrl";
import { isItalianIpaCode, isIso3166Alpha2LowerOrUpper } from "./formats";

export interface Issue {
  key: string;
  description: string;
}

type Data = Record<string, unknown>;

const DEPRECATED_DROP =
  "This key is DEPRECATED and will be removed in the future. It's safe to drop it";

const OEMBED = oembedSchemes.map(
  (scheme) =>
    new RegExp(
      "^" + scheme.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\\\*/g, ".*") + "$",
    ),
);

const isObject = (v: unknown): v is Data =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((s): s is string => typeof s === "string") : [];

// RFC 3986 scheme = ALPHA *( ALPHA / DIGIT / "+" / "-" / "." ).
const URL_SCHEME = /^([A-Za-z][A-Za-z0-9+.-]*):/;

// isRelativePathOrURL in fields.go: relative paths and HTTP(S) URLs only.
// Schemes are case-insensitive (RFC 3986), so "FILE:" is a file URL too.
function pathError(value: string, key: string): Issue | null {
  if (value.startsWith("/")) {
    return {
      key,
      description:
        "is an absolute path. Only relative paths or HTTP(s) URLs allowed",
    };
  }

  const scheme = URL_SCHEME.exec(value)?.[1].toLowerCase();
  if (scheme === undefined || scheme === "http" || scheme === "https") {
    return null;
  }
  if (scheme === "file") {
    return {
      key,
      description:
        "is a file:// URL. Only relative paths or HTTP(s) URLs allowed",
    };
  }

  return {
    key,
    description: `has an unsupported URL scheme '${scheme}'. Only relative paths or HTTP(s) URLs allowed`,
  };
}

// Extension check the parser runs on relative paths (toAbsoluteURL returns
// nil for absolute URLs when the network is disabled).
function extensionError(
  value: string,
  key: string,
  allowed: string[],
  message: (value: string) => string,
): Issue | null {
  if (goParseRequestURI(value)) return null;

  const file = value.split("/").pop() ?? "";
  const dot = file.lastIndexOf(".");
  const ext = dot >= 0 ? file.slice(dot).toLowerCase() : "";

  return allowed.includes(ext) ? null : { key, description: message(value) };
}

// validLogo and isImageFile in validations.go. The parser accepts the image
// formats of publiccode.yml 0.8.0 (JPEG, WebP, AVIF) whatever version the
// file declares.
const LOGO_EXTENSIONS = [".svg", ".svgz", ".png", ".jpg", ".jpeg", ".webp", ".avif"];
const SCREENSHOT_EXTENSIONS = [".png", ".jpg", ".jpeg", ".webp", ".avif"];

// e164 of go-playground/validator.
const E164 = /^\+?[1-9]\d{7,14}$/;

function checkLogo(value: unknown, key: string, errors: Issue[]) {
  if (typeof value !== "string" || value === "") return;

  const err =
    pathError(value, key) ??
    extensionError(
      value,
      key,
      LOGO_EXTENSIONS,
      (v) => `invalid file extension for: ${v}`,
    );
  if (err) errors.push(err);
}

function lowercaseCountries(list: unknown, key: string, warnings: Issue[]) {
  strings(list).forEach((c, i) => {
    if (isIso3166Alpha2LowerOrUpper(c) && c === c.toLowerCase()) {
      warnings.push({
        key: `${key}[${i}]`,
        description: `Lowercase country codes are DEPRECATED. Use uppercase instead ('${c.toUpperCase()}')`,
      });
    }
  });
}

export function checks(data: Data): { errors: Issue[]; warnings: Issue[] } {
  const errors: Issue[] = [];
  const warnings: Issue[] = [];

  // parser.go, right after the version warning.
  if (typeof data.isBasedOn === "string") {
    warnings.push({
      key: "isBasedOn",
      description:
        "The single string form is DEPRECATED and will be removed in the future. Use a one element array instead",
    });
  }

  checkLogo(data.logo, "logo", errors);

  if (typeof data.monochromeLogo === "string" && data.monochromeLogo !== "") {
    warnings.push({
      key: "monochromeLogo",
      description:
        "This key is DEPRECATED and will be removed in the future. Use 'logo' instead",
    });
    checkLogo(data.monochromeLogo, "monochromeLogo", errors);
  }

  if (isObject(data.intendedAudience)) {
    lowercaseCountries(
      data.intendedAudience.countries,
      "intendedAudience.countries",
      warnings,
    );
    strings(data.intendedAudience.scope).forEach((scope, i) => {
      if (scope === "government") {
        warnings.push({
          key: `intendedAudience.scope[${i}]`,
          description:
            "The 'government' scope is DEPRECATED and will be removed in the future. It's safe to drop it",
        });
      }
    });
    if (Array.isArray(data.intendedAudience.unsupportedCountries)) {
      warnings.push({
        key: "intendedAudience.unsupportedCountries",
        description:
          "This key is DEPRECATED and will be removed in the future. Use 'intendedAudience.countries' to list the targeted countries instead",
      });
    }
    lowercaseCountries(
      data.intendedAudience.unsupportedCountries,
      "intendedAudience.unsupportedCountries",
      warnings,
    );
  }

  const maintenance = isObject(data.maintenance) ? data.maintenance : {};
  if (Array.isArray(maintenance.contacts)) {
    maintenance.contacts.forEach((contact, i) => {
      const phone = isObject(contact) ? contact.phone : undefined;
      if (typeof phone === "string" && phone !== "" && !E164.test(phone)) {
        warnings.push({
          key: `maintenance.contacts[${i}].phone`,
          description:
            "Phone numbers SHOULD use the E.164 format, e.g. '+3923113215112'",
        });
      }
    });
  }

  const legal = isObject(data.legal) ? data.legal : {};
  // Like the parser, only look at keys that decode to the expected type.
  if (typeof legal.authorsFile === "string") {
    warnings.push({ key: "legal.authorsFile", description: DEPRECATED_DROP });
    const err = pathError(legal.authorsFile, "legal.authorsFile");
    if (err) errors.push(err);
  }
  if (typeof legal.repoOwner === "string") {
    warnings.push({
      key: "legal.repoOwner",
      description:
        "This key is DEPRECATED and will be removed in the future. Use 'organisation.name' instead",
    });
  }

  if (Array.isArray(data.inputTypes)) {
    warnings.push({ key: "inputTypes", description: DEPRECATED_DROP });
  }
  if (isObject(data.dependsOn) && Array.isArray(data.dependsOn.open)) {
    warnings.push({ key: "dependsOn.open", description: DEPRECATED_DROP });
  }
  if (Array.isArray(data.usedBy)) {
    warnings.push({ key: "usedBy", description: DEPRECATED_DROP });
  }
  if (Array.isArray(data.outputTypes)) {
    warnings.push({ key: "outputTypes", description: DEPRECATED_DROP });
  }

  const description = isObject(data.description) ? data.description : {};
  for (const [lang, desc] of Object.entries(description)) {
    if (!isObject(desc)) continue;
    const prefix = `description.${lang}`;

    if (typeof desc.genericName === "string" && desc.genericName.length > 0) {
      warnings.push({ key: `${prefix}.genericName`, description: DEPRECATED_DROP });
    }

    strings(desc.screenshots).forEach((s, i) => {
      const key = `${prefix}.screenshots[${i}]`;
      const err =
        pathError(s, key) ??
        extensionError(
          s,
          key,
          SCREENSHOT_EXTENSIONS,
          (v) => `'${v}' is not an image: invalid file extension for: ${v}`,
        );
      if (err) errors.push(err);
    });

    if (Array.isArray(desc.videos) && desc.videos.length > 0) {
      warnings.push({
        key: `${prefix}.videos`,
        description:
          "This key is DEPRECATED and will be removed in the future. Link videos from the documentation or the website instead",
      });
    }
    strings(desc.videos).forEach((v, i) => {
      if (!OEMBED.some((re) => re.test(v))) {
        errors.push({
          key: `${prefix}.videos[${i}]`,
          description: `'${v}' is not a valid video URL supporting oEmbed: invalid oEmbed link: ${v}`,
        });
      }
    });
  }

  let it = isObject(data.IT) ? data.IT : undefined;
  if (data.it !== undefined) {
    warnings.push({
      key: "it",
      description:
        "Lowercase country codes are DEPRECATED and will be removed in the future. Use 'IT' instead",
    });
    if (isObject(data.it)) it = data.it;
  }
  if (data.IT !== undefined && data.it !== undefined) {
    errors.push({ key: "it", description: "'IT' key already present. Remove this key" });
    it = isObject(data.IT) ? data.IT : undefined;
  }

  if (it) {
    if (it.conforme !== undefined) {
      warnings.push({ key: "IT.conforme", description: DEPRECATED_DROP });
    }

    const codiceIPA = isObject(it.riuso) ? it.riuso.codiceIPA : undefined;
    if (typeof codiceIPA === "string" && isItalianIpaCode(codiceIPA)) {
      warnings.push({
        key: "IT.riuso.codiceIPA",
        description: `This key is DEPRECATED and will be removed in the future. Use 'organisation.uri' and set it to 'urn:x-italian-pa:${codiceIPA}' instead`,
      });
    }
  }

  return { errors, warnings };
}
