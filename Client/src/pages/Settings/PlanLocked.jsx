// src/pages/Settings/PlanLocked.jsx - shown instead of a settings page the team's plan doesn't include
import React from 'react';
import { Lock } from 'lucide-react';

/**
 * @param {{ title: string, what: string, planName?: string, onUpgrade: () => void }} props
 */
const PlanLocked = ({ title, what, planName, onUpgrade }) => (
    <section className="card animate-in" aria-labelledby="locked-title">
        <div className="card-header">
            <h2 id="locked-title" className="heading-sm">{title}</h2>
        </div>
        <div className="flex flex-col items-center gap-3 p-10 text-center">
            <Lock className="h-6 w-6 text-fg-subtle" aria-hidden="true" />
            <p className="copy max-w-sm">
                {what} aren’t included in {planName ? `the ${planName} plan` : 'your plan'}. Choose a plan that includes them to use this page.
            </p>
            <button type="button" onClick={onUpgrade} className="btn btn-primary btn-sm">See plans</button>
        </div>
    </section>
);

export default PlanLocked;
