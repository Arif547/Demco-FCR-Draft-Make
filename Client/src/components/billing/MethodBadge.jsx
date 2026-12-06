// src/components/billing/MethodBadge.jsx - a small square marking a payment method:
// the admin's own logo if there is one, otherwise the brand's logo (bKash, Nagad, Rocket, Upay), a bank icon…
import React from 'react';
import { Landmark, Wallet } from 'lucide-react';
import { METHOD_TYPES } from '../../utils/paymentMethods';
import bkashLogo from '../../assets/payment-logos/bkash.png';
import nagadLogo from '../../assets/payment-logos/nagad.png';
import rocketLogo from '../../assets/payment-logos/rocket.png';
import upayLogo from '../../assets/payment-logos/upay.png';

// The logos of the mobile wallets, shown when an admin hasn't uploaded their own
const BRAND_LOGOS = { bkash: bkashLogo, nagad: nagadLogo, rocket: rocketLogo, upay: upayLogo };

const SIZES = {
    sm: { box: 'h-6 w-6 text-[11px]', icon: 'h-3.5 w-3.5' },
    md: { box: 'h-8 w-8 text-[13px]', icon: 'h-4 w-4' },
    lg: { box: 'h-12 w-12 text-[18px]', icon: 'h-5 w-5' },
};

const MethodBadge = ({ type, logo, size = 'md' }) => {
    const info = METHOD_TYPES[type];
    const { box, icon } = SIZES[size] || SIZES.md;

    const src = logo || BRAND_LOGOS[type];
    if (src) {
        return (
            <span className={`${box} inline-flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-white`} aria-hidden="true">
                <img src={src} alt="" className="h-full w-full object-contain" />
            </span>
        );
    }
    if (info?.color) {
        return (
            <span
                className={`${box} inline-flex shrink-0 items-center justify-center rounded-md font-bold text-white`}
                style={{ background: info.color }}
                aria-hidden="true"
            >
                {info.mark}
            </span>
        );
    }
    return (
        <span className={`${box} inline-flex shrink-0 items-center justify-center rounded-md border border-border bg-muted text-fg-muted`} aria-hidden="true">
            {type === 'bank' ? <Landmark className={icon} /> : <Wallet className={icon} />}
        </span>
    );
};

export default MethodBadge;
