import { landingPath, type MeResponse } from '@academy/shared';

/**
 * Where to go after signing in or up: the page they were heading to (an event check-in, a
 * course's Apply page, a lesson), else their home. Onboarding is never forced (the light
 * sign-up): the dashboard and profile nudge them to complete the profile, and the Apply page
 * lists exactly what a course still needs.
 *
 * Speakers study too: the page they asked for is kept; asking for nothing (the bare dashboard)
 * lands them on their home, the speaker portal.
 */
export function postLoginPath(me: MeResponse, locale: string, returnTo: string): string {
  return landingPath(me.role, returnTo, locale);
}

