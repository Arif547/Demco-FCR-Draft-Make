// utils/fcrTemplates.js - shared shape for the team's named FCR templates

/** API shape of one named template (Organization.fcrTemplates entry) */
const formatTemplate = (t) => ({
    id: t._id.toString(),
    name: t.name,
    template: t.template || null,
    dateFormat: t.dateFormat,
    serialPadding: t.serialPadding,
    updatedAt: t.updatedAt,
});

module.exports = { formatTemplate };
