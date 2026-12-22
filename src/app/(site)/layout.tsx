import "./site.css";

// The page depends on today's date and on live data.
export const dynamic = "force-dynamic";

// No data loading here: error.tsx cannot catch errors thrown by its own layout.
export default function SiteLayout({ children }: LayoutProps<"/">) {
  return children;
}
