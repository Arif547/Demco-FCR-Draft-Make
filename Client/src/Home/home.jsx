// src/Home/home.jsx - SaaS Landing Page
import React from 'react';
import { Link } from 'react-router';
import {
    ArrowRight, Check, Upload, Copy, FileText,
    Users, Shield, Zap, Clock, BarChart3, Globe,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import useBillingConfig, { formatBdt } from '../hooks/useBillingConfig';
import { periodLabel, planBullets } from '../utils/plans';

const SAMPLE_ENTRY = [
    ['ORDER NO.', 'PO-48213 / PO-48214'],
    ['DESCRIPTION OF GOODS.', 'Porcelain Dinner Set'],
    ['INVOICE NO.', '5001'],
    ['DATE', '15-01-2026'],
    ['EXP NO.', '1234/000123/2026'],
    ['CONTRACT NO.', 'LC-0001'],
    ['H. S. CODE', '6911.10.00'],
    ['COUNTRY', 'US'],
];

const steps = [
    { icon: Upload, title: 'Upload', description: 'Drop in the CSV export of your shipment sheet. Required columns are checked before anything is processed.' },
    { icon: Zap, title: 'Process', description: 'Dates become DD-MM-YYYY, EXP serials are zero-padded and every row becomes a ready FCR text block.' },
    { icon: Copy, title: 'Copy', description: 'One click copies an entry. Copied boxes are tracked, so you always know where you left off.' },
];

const features = [
    { icon: FileText, title: 'Formatted output', desc: 'Structured FCR text with the correct date formats, serial numbers and HS code.' },
    { icon: BarChart3, title: 'Progress tracking', desc: 'See how many entries are copied in each project, and filter what is left.' },
    { icon: Clock, title: 'Save & resume', desc: 'Projects live in the cloud. Start on one machine, finish on another.' },
    { icon: Users, title: 'Team access', desc: 'Invite teammates to your organization and work on the same projects.' },
    { icon: Shield, title: 'Private by default', desc: 'Authenticated access with per-organization data isolation.' },
    { icon: Globe, title: 'Multi-country', desc: 'Country codes, AD codes and EXP formats for international shipments.' },
];

// Shown while the real plans load (an admin edits them in /admin)
const fallbackPlans = [
    {
        key: 'free',
        isFree: true,
        name: 'Free',
        price: '৳0',
        period: 'forever',
        blurb: 'For trying the workflow on a real shipment.',
        items: ['2 projects', 'CSV upload', 'Copy tracking', '2 team members', 'Cloud storage'],
        cta: 'Start for free',
        primary: false,
    },
    {
        key: 'yearly',
        isFree: false,
        name: 'Pro',
        price: null, // from the server (PRO_YEARLY_PRICE_BDT)
        period: 'per year',
        blurb: 'For export teams processing shipments every week.',
        items: ['Unlimited projects', 'CSV upload', 'Copy tracking', '2 team members', 'DOC export', 'Priority support'],
        cta: 'Start free, upgrade later',
        primary: true,
    },
];

const SectionHeading = ({ label, title, description }) => (
    <div className="mb-12 max-w-2xl">
        <p className="label-mono mb-3">{label}</p>
        <h2 className="heading-lg mb-3">{title}</h2>
        {description && <p className="copy-lg">{description}</p>}
    </div>
);

const Home = () => {
    const { isAuthenticated } = useAuth();
    const { config: billing } = useBillingConfig();
    // Signed in: free plan goes to the app, a paid plan to Settings > Billing with that plan chosen.
    // Signed out: sign up first.
    const planLink = (p) => {
        if (!isAuthenticated) return '/register';
        return p.isFree ? '/projects' : `/settings?tab=billing&plan=${encodeURIComponent(p.key)}`;
    };
    const proPrice = billing ? formatBdt(billing.priceBdt) : '৳—';
    const plans = billing?.plans
        ? billing.plans.map((p) => ({
            name: p.name,
            price: formatBdt(p.priceBdt),
            period: periodLabel(p.durationDays),
            blurb: p.description,
            items: planBullets(p),
            cta: p.isFree ? 'Start for free' : 'Start free, upgrade later',
            primary: p.popular,
            key: p.key,
            isFree: p.isFree,
        }))
        : fallbackPlans;

    return (
        <div>
            {/* Hero */}
            <section className="relative overflow-hidden border-b border-border">
                <div className="bg-grid fade-bottom pointer-events-none absolute inset-0" aria-hidden="true" />
                <div className="container-page relative grid items-center gap-14 py-20 md:py-28 lg:grid-cols-[1.1fr_1fr]">
                    <div className="animate-in">
                        <Link
                            to={isAuthenticated ? '/fcr-draft' : '/register'}
                            className="mb-8 inline-flex items-center gap-2 rounded-full border border-border bg-surface py-1 pl-1 pr-3 text-[13px] text-fg-muted shadow-sm transition-colors hover:border-border-strong hover:text-fg"
                        >
                            <span className="badge badge-blue">New</span>
                            Dark mode and a fresh new look
                            <ArrowRight className="h-3.5 w-3.5" />
                        </Link>

                        <h1 className="display mb-6">
                            FCR entries,
                            <br />
                            <span className="text-fg-subtle">without the typing.</span>
                        </h1>

                        <p className="copy-lg mb-10 max-w-lg">
                            Upload your shipment spreadsheet, process it in one click and copy perfectly
                            formatted FCR text — with progress tracked for every box.
                        </p>

                        <div className="flex flex-wrap items-center gap-3">
                            {isAuthenticated ? (
                                <>
                                    <Link to="/fcr-draft" className="btn btn-primary btn-lg">
                                        New FCR draft
                                        <ArrowRight />
                                    </Link>
                                    <Link to="/projects" className="btn btn-secondary btn-lg">
                                        View projects
                                    </Link>
                                </>
                            ) : (
                                <>
                                    <Link to="/register" className="btn btn-primary btn-lg">
                                        Start for free
                                        <ArrowRight />
                                    </Link>
                                    <Link to="/login" className="btn btn-secondary btn-lg">
                                        Log in
                                    </Link>
                                </>
                            )}
                        </div>
                        <p className="mt-6 text-[13px] text-fg-subtle">
                            {!isAuthenticated && <>2 projects free · No credit card required · </>}
                            Need invoice descriptions from PO numbers?{' '}
                            <Link to="/po-processor" className="text-fg underline-offset-4 hover:underline">
                                Open the PO Processor
                            </Link>
                        </p>
                    </div>

                    {/* Product preview */}
                    <div className="animate-in relative [animation-delay:120ms]">
                        <div className="card overflow-hidden shadow-lg">
                            <div className="flex items-center justify-between border-b border-border bg-bg-subtle px-4 py-2.5">
                                <div className="flex items-center gap-1.5">
                                    <span className="h-2.5 w-2.5 rounded-full bg-border-strong" />
                                    <span className="h-2.5 w-2.5 rounded-full bg-border-strong" />
                                    <span className="h-2.5 w-2.5 rounded-full bg-border-strong" />
                                </div>
                                <span className="font-mono text-xs text-fg-subtle">invoice-5001.txt</span>
                                <span className="badge badge-green">
                                    <Check /> Copied
                                </span>
                            </div>
                            <div className="p-5 font-mono text-[12.5px] leading-6">
                                <p className="text-fg">100% PORCELAIN TABLEWARE</p>
                                {SAMPLE_ENTRY.map(([k, v]) => (
                                    <p key={k} className="flex gap-2">
                                        <span className="text-fg-subtle">{k} :</span>
                                        <span className="text-fg">{v}</span>
                                    </p>
                                ))}
                            </div>
                            <div className="border-t border-border px-5 py-3">
                                <div className="mb-2 flex items-center justify-between text-xs text-fg-muted">
                                    <span>Shipment progress</span>
                                    <span className="tabular font-mono">24 / 36</span>
                                </div>
                                <div className="progress">
                                    <span style={{ width: '66%' }} />
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* How it works */}
            <section className="border-b border-border py-20 md:py-28">
                <div className="container-page">
                    <SectionHeading
                        label="How it works"
                        title="From spreadsheet to clipboard in three steps."
                        description="No templates to maintain and no manual formatting."
                    />
                    <div className="grid overflow-hidden rounded-xl border border-border md:grid-cols-3">
                        {steps.map((s, i) => (
                            <div
                                key={s.title}
                                className={`bg-surface p-8 ${i > 0 ? 'border-t border-border md:border-l md:border-t-0' : ''}`}
                            >
                                <div className="mb-10 flex items-center justify-between">
                                    <s.icon className="h-5 w-5 text-fg" />
                                    <span className="font-mono text-xs text-fg-subtle">0{i + 1}</span>
                                </div>
                                <h3 className="heading-sm mb-2">{s.title}</h3>
                                <p className="copy">{s.description}</p>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* Features */}
            <section className="border-b border-border bg-bg-subtle py-20 md:py-28">
                <div className="container-page">
                    <SectionHeading
                        label="Features"
                        title="Built for FCR work in the export industry."
                    />
                    <div className="grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-3">
                        {features.map((f) => (
                            <div key={f.title} className="bg-surface p-6 transition-colors hover:bg-bg-subtle">
                                <f.icon className="mb-4 h-5 w-5 text-fg-muted" />
                                <h3 className="mb-1.5 text-[15px] font-medium tracking-[-0.01em]">{f.title}</h3>
                                <p className="copy">{f.desc}</p>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* Pricing */}
            <section className="border-b border-border py-20 md:py-28">
                <div className="container-page">
                    <SectionHeading
                        label="Pricing"
                        title="Start free. Upgrade when you need more."
                    />
                    <div className={`grid gap-6 md:grid-cols-2 ${plans.length > 2 ? 'max-w-6xl lg:grid-cols-3' : 'max-w-4xl'}`}>
                        {plans.map((p) => (
                            <div
                                key={p.name}
                                className={`card flex flex-col p-8 ${p.primary ? 'border-fg/80 shadow-lg dark:border-fg/40' : ''}`}
                            >
                                <div className="mb-6 flex items-center justify-between">
                                    <h3 className="heading-sm">{p.name}</h3>
                                    {p.primary && <span className="badge badge-blue">Popular</span>}
                                </div>
                                <p className="mb-1 flex items-baseline gap-1.5">
                                    <span className="heading-xl tabular">{p.price ?? proPrice}</span>
                                    <span className="text-sm text-fg-muted">{p.period}</span>
                                </p>
                                <p className="copy mb-8">{p.blurb}</p>
                                <ul className="mb-8 space-y-3">
                                    {p.items.map((item) => (
                                        <li key={item} className="flex items-center gap-2.5 text-sm">
                                            <Check className="h-4 w-4 text-fg-muted" />
                                            {item}
                                        </li>
                                    ))}
                                </ul>
                                <Link
                                    to={planLink(p)}
                                    className={`btn mt-auto w-full ${p.primary ? 'btn-primary' : 'btn-secondary'}`}
                                >
                                    {isAuthenticated ? (p.isFree ? 'Open my projects' : `Get ${p.name}`) : p.cta}
                                </Link>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* CTA */}
            <section className="relative overflow-hidden">
                <div className="bg-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)]" aria-hidden="true" />
                <div className="container-page relative flex flex-col items-center py-24 text-center md:py-32">
                    <h2 className="heading-xl mb-4 max-w-2xl">Ready to stop typing FCR entries?</h2>
                    <p className="copy-lg mb-8 max-w-lg">
                        Process your next shipment in minutes instead of hours.
                    </p>
                    <div className="flex flex-wrap justify-center gap-3">
                        <Link to={isAuthenticated ? '/fcr-draft' : '/register'} className="btn btn-primary btn-lg">
                            {isAuthenticated ? 'New FCR draft' : 'Start for free'}
                            <ArrowRight />
                        </Link>
                    </div>
                </div>
            </section>
        </div>
    );
};

export default Home;
