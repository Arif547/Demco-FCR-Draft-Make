// src/utils/fcrTemplates.js - the team's FCR formats as one list
//
// "Standard" is the team's main format (organization.fcrFormat, id null). Named templates
// (organization.fcrTemplates) are extra formats such as "US buyer" or "EU buyer".
import { DEFAULT_FCR_FORMAT, resolveFcrFormat } from './formatters';

export const STANDARD_TEMPLATE_NAME = 'Standard';

/** True when a format differs from the built-in default */
export const isCustomFormat = (format) => {
    const f = resolveFcrFormat(format);
    return (
        f.template !== DEFAULT_FCR_FORMAT.template ||
        f.dateFormat !== DEFAULT_FCR_FORMAT.dateFormat ||
        f.serialPadding !== DEFAULT_FCR_FORMAT.serialPadding
    );
};

/**
 * All formats the team can pick, Standard first.
 * Each: { id (null for Standard), name, isStandard, template, dateFormat, serialPadding, updatedAt }
 */
export const getFcrTemplates = (organization) => [
    {
        ...resolveFcrFormat(organization?.fcrFormat),
        id: null,
        name: STANDARD_TEMPLATE_NAME,
        isStandard: true,
        updatedAt: organization?.fcrFormat?.updatedAt || null,
    },
    ...(organization?.fcrTemplates || []).map((t) => ({
        ...resolveFcrFormat(t),
        id: t.id,
        name: t.name,
        isStandard: false,
        updatedAt: t.updatedAt || null,
    })),
];

/** The template with this id, or undefined when it no longer exists (null/undefined id = Standard) */
export const findFcrTemplate = (templates, id) => templates.find((t) => t.id === (id || null));
