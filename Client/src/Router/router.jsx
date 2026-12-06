import { createBrowserRouter } from "react-router";
import Root from "../Root";
import ErrorPage from "../ErrorPage";
import LoginPage from "../pages/Auth/LoginPage";
import RegisterPage from "../pages/Auth/RegisterPage";
import ProtectedRoute from "../components/common/ProtectedRoute";
import home from "../Home/home";

// Every page except the home and sign-in pages is loaded when it is first opened, so a
// first visit (often on a slow connection) doesn't download the whole app, the spreadsheet
// library included. `load` is () => import('...') of a page with a default export.
const page = (load) => async () => ({ Component: (await load()).default });
const protectedPage = (load) => async () => {
    const Page = (await load()).default;
    return { Component: () => <ProtectedRoute><Page /></ProtectedRoute> };
};

const PoProcessor = page(() => import("../pages/PoProcessor/PoProcessorPage"));
const DataFormatter = page(() => import("../pages/DataFormatter/DataFormatterPage"));
const FcrDraft = protectedPage(() => import("../FCRDraftGenerator"));
const Projects = protectedPage(() => import("../ProjectsDashboard/ProjectsDashboard"));
const ProjectDetail = protectedPage(() => import("../ProjectDetailPage/ProjectDetailPage"));
const Settings = protectedPage(() => import("../pages/Settings/SettingsPage"));
const Admin = protectedPage(() => import("../pages/Admin/AdminPage"));

export const router = createBrowserRouter([
    // Auth routes (no layout wrapper)
    {
        path: "/login",
        Component: LoginPage,
    },
    {
        path: "/register",
        Component: RegisterPage,
    },
    {
        // Where the links in Firebase emails land: reset password, verify email
        path: "/auth/action",
        lazy: page(() => import("../pages/Auth/AuthActionPage")),
    },

    // App routes (the ones that need an account are wrapped in ProtectedRoute)
    {
        path: "/",
        Component: Root,
        errorElement: <ErrorPage />,
        children: [
            {
                index: true,
                path: '/',
                Component: home,
            },
            {
                // Works in the browser only, no account needed (it was the old home page)
                path: '/po-processor',
                lazy: PoProcessor,
            },
            {
                // Works in the browser only, no account needed. /dataFormatter is the old site's address.
                path: '/data-formatter',
                lazy: DataFormatter,
            },
            {
                path: '/dataFormatter',
                lazy: DataFormatter,
            },
            {
                path: '/fcr-draft',
                lazy: FcrDraft,
            },
            {
                // Keep old URL as redirect for bookmarks
                path: '/FcrDarftMake',
                lazy: FcrDraft,
            },
            {
                path: '/projects',
                lazy: Projects,
            },
            {
                // Keep old URL as redirect for bookmarks
                path: '/ProjectsDashboard',
                lazy: Projects,
            },
            {
                path: '/project/:projectId',
                lazy: ProjectDetail,
            },
            {
                path: '/settings',
                lazy: Settings,
            },
            {
                // Site admins only (the page and the API both check)
                path: '/admin',
                lazy: Admin,
            },
        ]
    },
]);
