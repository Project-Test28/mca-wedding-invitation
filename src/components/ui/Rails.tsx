/** The two halves of the club shield along the screen: green on the left, red on the right, a golden thread inside. */
export function Rails({ className = '' }: { className?: string }) {
  return (
    <div className={`rails ${className}`} aria-hidden="true">
      <i className="rail rail--green" />
      <i className="rail rail--red" />
    </div>
  );
}
