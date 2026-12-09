/** Re-mounts on every navigation: the `a-page` wrapper plays the staggered enter animation (admin.css › motion). */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="a-page">{children}</div>;
}
