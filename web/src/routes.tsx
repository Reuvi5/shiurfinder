// Which page to show for each web address.
//
// Every page is listed here once. To work on a page, edit its own file
// (e.g. features/shiur-page/ShiurPage.tsx), not this one. Adding a new page
// later means adding one route below.

import { Outlet, createRootRoute, createRoute, createRouter } from '@tanstack/react-router';
import { AccountPage } from './features/account/AccountPage';
import { parseAccountSearch, parseResetSearch } from './features/account/account.search';
import { ForgotPasswordPage } from './features/account/ForgotPasswordPage';
import { ResetPasswordPage } from './features/account/ResetPasswordPage';
import { SignInPage } from './features/account/SignInPage';
import { SignUpPage } from './features/account/SignUpPage';
import { DarkModeSync } from './features/account/useDarkMode';
import { DbDownBanner } from './features/db-status/DbDownBanner';
import { DbStatusPage } from './features/db-status/DbStatusPage';
import { MapScreen } from './features/map/MapScreen';
import { parseMapSearch } from './features/map/map.search';
import { PortalPage } from './features/publisher-portal/PortalPage';
import { PublisherPage } from './features/publisher-page/PublisherPage';
import { SchedulePage } from './features/schedule/SchedulePage';
import { ShiurPage } from './features/shiur-page/ShiurPage';
import { BecomePublisherPage } from './features/publisher-requests/BecomePublisherPage';
import { ModeratorPage } from './features/moderation/ModeratorPage';
import { JoinPage } from './features/team/JoinPage';
import { TeamPage } from './features/team/TeamPage';
import { parseJoinSearch } from './features/team/team.search';

/**
 * Every page. DarkModeSync puts the user's light or dark mode on it (FR-4).
 * DbDownBanner shows a bar while the database is down.
 */
const rootRoute = createRootRoute({
  component: () => (
    <>
      <DarkModeSync />
      <DbDownBanner />
      <Outlet />
    </>
  ),
});

/** / : the map home screen (FR-5). ?shul=&shiur= say what's open (map.search.ts). */
const mapRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: MapScreen,
  validateSearch: parseMapSearch,
});

/** /portal : publisher portal, create a shiur (FR-20). Needs sign-in and a shul's team. */
const portalRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/portal',
  component: PortalPage,
});

/** /shul/123 : a shul page (FR-10) */
const publisherRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/shul/$id',
  component: PublisherPage,
});

/** /maggid/123 : a maggid shiur page (FR-10). Same page component as /shul. */
const maggidRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/maggid/$id',
  component: PublisherPage,
});

/** /shiur/456 : one date of a shiur (FR-9). The id is the occurrence id. */
const shiurRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/shiur/$id',
  component: ShiurPage,
});

/** /sign-in?redirect=/shiur/456 : sign in, then go back to that page (FR-2) */
const signInRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/sign-in',
  component: SignInPage,
  validateSearch: parseAccountSearch,
});

/** /sign-up?redirect=/shiur/456 : create an account (FR-2) */
const signUpRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/sign-up',
  component: SignUpPage,
  validateSearch: parseAccountSearch,
});

/** /account : the signed-in user's settings (FR-4) */
const accountRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/account',
  component: AccountPage,
});

/** /forgot-password : email a link to choose a new password (FR-2) */
const forgotPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/forgot-password',
  component: ForgotPasswordPage,
});

/** /reset-password?token=… : choose the new password; the email's link opens it (FR-2) */
const resetPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/reset-password',
  component: ResetPasswordPage,
  validateSearch: parseResetSearch,
});

/** /schedule : My Schedule, the signed-in user's saves and follows (FR-11, FR-12) */
const scheduleRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/schedule',
  component: SchedulePage,
});

/** /status : is the AWS database up, and start it if it's stopped */
const statusRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/status',
  component: DbStatusPage,
});

/** /become-publisher : ask to add a shul, or yourself as a maggid shiur (FR-17) */
const becomePublisherRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/become-publisher',
  component: BecomePublisherPage,
});

/** /team/123 : a shul's or maggid shiur's team, and inviting people (FR-18) */
const teamRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/team/$publisherId',
  component: TeamPage,
});

/** /join?token=… : the invitation email's link, to join a team (FR-18) */
const joinRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/join',
  component: JoinPage,
  validateSearch: parseJoinSearch,
});

/** /moderator : approve or reject new shuls and maggidei shiur (FR-23) */
const moderatorRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/moderator',
  component: ModeratorPage,
});

const routeTree = rootRoute.addChildren([
  mapRoute,
  portalRoute,
  publisherRoute,
  maggidRoute,
  shiurRoute,
  signInRoute,
  signUpRoute,
  accountRoute,
  forgotPasswordRoute,
  resetPasswordRoute,
  scheduleRoute,
  statusRoute,
  becomePublisherRoute,
  teamRoute,
  joinRoute,
  moderatorRoute,
]);

export const router = createRouter({ routeTree });

// Lets TypeScript check links, e.g. <Link to="/shul/$id" params={{ id }} />.
declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
