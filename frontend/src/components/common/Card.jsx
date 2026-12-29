export default function Card({ children, className = '', hover = false, ...props }) {
  return (
    <div
      className={`card-surface ${
        hover ? 'hover:-translate-y-0.5 hover:border-violet-300/70 hover:shadow-soft dark:hover:border-violet-700/60' : ''
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
