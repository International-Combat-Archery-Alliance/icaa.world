import { useLocation } from 'react-router-dom';
import { cn } from '@/lib/utils';

const routeToHeaderMap: Record<string, string> = {
  '/about-icaa': 'About The ICAA',
  '/about-sport': 'The Sport: Combat Archery',
  '/official-rules': 'Official Rules',
  '/our-communities': 'The Alliance',
  '/events': 'Events',
  '/circuits': 'Circuits',
  '/contact': 'Contact Us',
  '/admin': 'Admin',
  '/mailing-list': 'Mailing List Sign Up',
  '/donate': 'Donate',
  '/espn': 'ESPN8: The Ocho - Combat Archery All Stars 2026',
  '/donation/success': 'Thank You!',
  '/vote': 'MVP Voting',
};

function getHeaderTextForParameterizedRoute(pathname: string): string | null {
  if (pathname.match(/^\/events\/[^/]+\/register-free-agent$/)) {
    return 'Free Agent Registration';
  }

  if (pathname.match(/^\/events\/[^/]+\/register-team$/)) {
    return 'Team Registration';
  }

  if (pathname.match(/^\/events\/[^/]+\/payment$/)) {
    return 'Event Payment';
  }

  if (pathname.match(/^\/events\/[^/]+\/success$/)) {
    return 'Thank you for signing up!';
  }

  if (pathname.match(/^\/vote\/[^/]+$/)) {
    return 'Voting';
  }

  if (pathname.match(/^\/circuits\/[^/]+$/)) {
    return 'Circuits';
  }

  return null;
}

export default function Header({
  contentOffsetClass,
}: {
  contentOffsetClass: string;
}) {
  const location = useLocation();

  if (location.pathname === '/') {
    return null;
  }

  const headerText =
    routeToHeaderMap[location.pathname] ||
    getHeaderTextForParameterizedRoute(location.pathname);

  if (!headerText) {
    return null;
  }

  return (
    <header
      className={cn(
        'bg-[#0a1c4a] transition-[margin-left] duration-200',
        contentOffsetClass,
      )}
    >
      <div className="flex items-center justify-center px-4 py-4 md:px-8">
        <h1 className="text-center font-['Montserrat',sans-serif] text-2xl text-[#ff5722] sm:text-3xl md:text-4xl lg:text-5xl xl:text-6xl">
          {headerText}
        </h1>
      </div>
    </header>
  );
}
