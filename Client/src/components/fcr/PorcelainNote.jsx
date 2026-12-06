// src/components/fcr/PorcelainNote.jsx - which recycled PO list FCR Draft uses for the porcelain line
import React, { useMemo } from 'react';
import { Link } from 'react-router';
import { AlertTriangle, Recycle } from 'lucide-react';
import {
    KIND_LABELS, TYPE_NORMAL, porcelainKind, splitPoNumbers,
} from '../../utils/porcelain';
import usePorcelainTexts from '../../hooks/usePorcelainTexts';
import { resolveFcrFormat } from '../../utils/formatters';
import { templatePlaceholders } from '../../utils/dataChecks';

/**
 * @param {{ rows: object[], format: object, recycled: Set<string>, settingsLink: string }} props
 */
const PorcelainNote = ({ rows, format, recycled, settingsLink }) => {
    const template = resolveFcrFormat(format).template;
    const usesPorcelain = templatePlaceholders(template).includes('porcelain');
    const { texts } = usePorcelainTexts();

    const counts = useMemo(() => {
        const c = { Normal: 0, Recycled: 0, Mixed: 0 };
        if (!recycled.size) return c;
        rows.forEach((row) => {
            c[KIND_LABELS[porcelainKind(splitPoNumbers(row['PO Numbers']), recycled)]]++;
        });
        return c;
    }, [rows, recycled]);

    if (!usesPorcelain) {
        // A format that still has the fixed first line: recycled invoices would say 100% porcelain
        if (!recycled.size || !template.includes(TYPE_NORMAL) || counts.Recycled + counts.Mixed === 0) return null;
        return (
            <div className="note note-warning mt-4" role="status">
                <AlertTriangle aria-hidden="true" />
                <span className="text-[13px]">
                    <span className="tabular">{counts.Recycled + counts.Mixed}</span> of these invoices {counts.Recycled + counts.Mixed === 1 ? 'has' : 'have'} recycled POs, but the “{format.name}” format
                    always prints <span className="font-mono text-[12px]">{TYPE_NORMAL}</span>.{' '}
                    <Link to={settingsLink} className="font-medium underline underline-offset-4">
                        Replace that line with {'{{porcelain}}'}
                    </Link>{' '}
                    so each box gets the right text.
                </span>
            </div>
        );
    }

    return (
        <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-fg-muted">
            <Recycle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {recycled.size ? (
                <>
                    <span>
                        Porcelain line uses <span className="tabular">{recycled.size}</span> recycled PO{recycled.size === 1 ? '' : 's'} from your team’s list:
                    </span>
                    <span className="tabular">
                        {counts.Normal} normal · {counts.Recycled} recycled · {counts.Mixed} mixed
                    </span>
                </>
            ) : (
                <span>Your team has no recycled PO list yet, so every box says “{texts.normal}”.</span>
            )}
            <Link to="/po-processor" className="text-fg underline-offset-4 hover:underline">
                {recycled.size ? 'Edit list' : 'Add the list'}
            </Link>
        </p>
    );
};

export default PorcelainNote;
