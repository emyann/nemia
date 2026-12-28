import { composeTailwindRenderProps, Link, type LinkProps } from '@/components/ui/ds';
import { routeLink } from '../nav/routeLink';

/**
 * A link to a route, as the kit draws one (`routeLink`), in the colour of the text around it: what the Agents pages link a node and an
 * agent with.
 */
export const RouteLink = routeLink(InheritedLink);

/**
 * The kit's link in the colour of the text around it, and with no underline unless the caller's classes give one: the board's route
 * links are pills, rows and words alike, and each says its own underline, as the bare link they were drawn with did.
 */
function InheritedLink({ className, ...props }: LinkProps) {
  return <Link color="inherit" {...props} className={composeTailwindRenderProps(className, 'no-underline')} />;
}
