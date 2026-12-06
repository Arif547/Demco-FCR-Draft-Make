// src/utils/draftStorage.js - keep the in-progress FCR Draft in localStorage (per user)
//
// The draft survives refreshes and closed tabs on this device. It is separate from
// cloud projects, so it never uses up the plan's project quota.

const VERSION = 1;

export const draftKeyFor = (userId) => (userId ? `fcr-draft:v${VERSION}:${userId}` : null);

export const readDraft = (key) => {
    if (!key) return null;
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        const draft = JSON.parse(raw);
        return draft && draft.version === VERSION ? draft : null;
    } catch {
        return null;
    }
};

/**
 * Save the draft. Returns 'saved', 'saved-without-source' (raw rows dropped to fit),
 * 'cleared' (nothing worth keeping) or 'failed'.
 */
export const writeDraft = (key, draft) => {
    if (!key) return 'failed';
    const hasContent = draft.processedData?.length || draft.inputData?.length || draft.projectName?.trim();
    if (!hasContent) {
        clearDraft(key);
        return 'cleared';
    }

    const payload = { ...draft, version: VERSION, savedAt: Date.now() };
    try {
        localStorage.setItem(key, JSON.stringify(payload));
        return 'saved';
    } catch {
        // Probably over the storage quota: the raw rows are only needed to re-process, so drop them
        try {
            localStorage.setItem(key, JSON.stringify({ ...payload, inputData: null }));
            return 'saved-without-source';
        } catch {
            return 'failed';
        }
    }
};

export const clearDraft = (key) => {
    if (!key) return;
    try {
        localStorage.removeItem(key);
    } catch {
        /* ignore */
    }
};
