import { motion } from 'framer-motion';

interface SearchLogoProps {
  engineName?: string;
}

/**
 * Renders a neutral browser identity label on the New Tab Page.
 * Previously showed a Google wordmark for Google search; now always
 * renders a clean, minimal wordmark in the browser's own style.
 */
export function SearchLogo({ engineName }: SearchLogoProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: 'easeOut' }}
      className="relative z-10 mb-6 select-none pointer-events-none"
      aria-hidden="true"
    >
      <h1 className="text-[88px] leading-none font-medium tracking-normal text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.22)]">
        {engineName || 'New Tab'}
      </h1>
    </motion.div>
  );
}
