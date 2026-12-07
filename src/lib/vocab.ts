// Vocabularies the runtime library needs, kept apart from src/constants.ts
// so that importing the library doesn't pull in the license list.

// Values libpubliccode (formerly publiccode-parser-go) accepts for
// publiccodeYmlVersion (SupportedVersions in publiccode.go, here in version
// order). It validates all of them with the same (v0) rules; "0" means "the
// latest 0.x".
export const parserVersions = [
	"0",
	"0.2",
	"0.2.0",
	"0.2.1",
	"0.2.2",
	"0.3",
	"0.3.0",
	"0.4",
	"0.4.0",
	"0.5",
	"0.5.0",
	"0.7",
	"0.7.0",
	"0.8",
	"0.8.0",
];

// Values this library accepts: the same as the parser's, now that it
// supports 0.8 too. All 0.x versions share the v0 rules.
export const versions = [...parserVersions];

// Aliases accepted by `supports[].id` (publiccode-parser-go supports_id).
export const supportsAliases = [
	"gdpr",
	"eidas",
	"nis2",
	"cra",
	"spid",
	"cie",
	"anpr",
	"pagopa",
	"io",
];
