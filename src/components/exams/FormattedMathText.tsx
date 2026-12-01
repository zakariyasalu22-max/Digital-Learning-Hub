import React from 'react';

function normalizeMathString(raw: string): string {
  return raw
    .replace(/\$\$([\s\S]*?)\$\$/g, '$1')
    .replace(/\$([^$]+)\$/g, '$1')
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '($1)/($2)')
    .replace(/\\sqrt\{([^}]+)\}/g, '√($1)')
    .replace(/\\times/g, '×')
    .replace(/\\cdot/g, '·')
    .replace(/\\div/g, '÷')
    .replace(/\\pm/g, '±')
    .replace(/\\pi/g, 'π')
    .replace(/\\theta/g, 'θ')
    .replace(/\\alpha/g, 'α')
    .replace(/\\beta/g, 'β')
    .replace(/\\gamma/g, 'γ')
    .replace(/\\lambda/g, 'λ')
    .replace(/\\mu/g, 'μ')
    .replace(/\\omega/g, 'ω')
    .replace(/\\Omega/g, 'Ω')
    .replace(/\\Delta/g, 'Δ')
    .replace(/\\Sigma/g, 'Σ')
    .replace(/\\infty/g, '∞')
    .replace(/\\rightarrow|\\to/g, '→')
    .replace(/\\leftrightarrow/g, '↔')
    .replace(/\\le/g, '≤')
    .replace(/\\ge/g, '≥')
    .replace(/\\ne/g, '≠')
    .replace(/\\approx/g, '≈')
    .replace(/\\propto/g, '∝')
    .replace(/\\degree|\^\\circ/g, '°');
}

export const FormattedMathText: React.FC<{
  text: string;
  className?: string;
}> = ({ text, className = '' }) => {
  if (!text) return null;
  const cleaned = normalizeMathString(text);

  // Split tokens like x^2, x^{n-1}, H_2, CO_{2} for clean <sup>/<sub> rendering
  const regex = /(\^\{[^}]+\}|\^[A-Za-z0-9+\-−]+|_\{[^}]+\}|_[A-Za-z0-9]+)/g;
  const parts = cleaned.split(regex);

  return (
    <span className={className}>
      {parts.map((part, idx) => {
        if (!part) return null;
        if (part.startsWith('^{') && part.endsWith('}')) {
          return (
            <sup key={idx} className="text-[0.75em] leading-none">
              {part.slice(2, -1)}
            </sup>
          );
        }
        if (part.startsWith('^') && part.length > 1) {
          return (
            <sup key={idx} className="text-[0.75em] leading-none">
              {part.slice(1)}
            </sup>
          );
        }
        if (part.startsWith('_{') && part.endsWith('}')) {
          return (
            <sub key={idx} className="text-[0.75em] leading-none">
              {part.slice(2, -1)}
            </sub>
          );
        }
        if (part.startsWith('_') && part.length > 1) {
          return (
            <sub key={idx} className="text-[0.75em] leading-none">
              {part.slice(1)}
            </sub>
          );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </span>
  );
};
