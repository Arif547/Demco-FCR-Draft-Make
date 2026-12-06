// src/utils/paymentMethods.js - the ways customers can pay for Pro (shared by Settings → Billing and /admin)

export const WALLETS = ['bkash', 'nagad', 'rocket', 'upay'];
export const isWallet = (type) => WALLETS.includes(type);

/** Display name, brand colour for the small badge, and the letter on it */
export const METHOD_TYPES = {
    bkash: { name: 'bKash', color: '#E2136E', mark: 'b' },
    nagad: { name: 'Nagad', color: '#EC1C24', mark: 'N' },
    rocket: { name: 'Rocket', color: '#8C3494', mark: 'R' },
    upay: { name: 'Upay', color: '#0054A6', mark: 'U' },
    bank: { name: 'Bank transfer', color: null, mark: null },
    custom: { name: 'Custom', color: null, mark: null },
};

export const ACCOUNT_TYPES = [
    { id: 'personal', label: 'Personal' },
    { id: 'merchant', label: 'Merchant' },
    { id: 'agent', label: 'Agent' },
];

// What the customer chooses in the wallet app (same table as the server)
const WALLET_ACTIONS = {
    bkash: { personal: 'Send Money', merchant: 'Payment', agent: 'Cash Out' },
    nagad: { personal: 'Send Money', merchant: 'Merchant Pay', agent: 'Cash Out' },
    rocket: { personal: 'Send Money', merchant: 'Merchant Pay', agent: 'Cash Out' },
    upay: { personal: 'Send Money', merchant: 'Pay', agent: 'Cash Out' },
};

export const walletAction = (type, accountType = 'personal') => WALLET_ACTIONS[type]?.[accountType] || 'Send Money';

export const methodName = (m) => m?.label || m?.name || METHOD_TYPES[m?.type]?.name || 'Payment';

/** A new, empty method of this type for the admin form */
export const blankMethod = (type) => ({
    id: null,
    type,
    enabled: true,
    label: '',
    number: '',
    accountType: 'personal',
    bankName: '',
    accountName: '',
    accountNumber: '',
    branch: '',
    routingNumber: '',
    details: '',
    note: '',
    logo: '',
});

/** One line saying where the money goes, for lists */
export const methodSummary = (m) => {
    if (isWallet(m.type)) {
        const type = ACCOUNT_TYPES.find((t) => t.id === m.accountType)?.label || 'Personal';
        return `${m.number} · ${type} · ${walletAction(m.type, m.accountType)}`;
    }
    if (m.type === 'bank') return [m.bankName, m.accountNumber, m.branch].filter(Boolean).join(' · ');
    return (m.details || '').split('\n')[0];
};
