import React from 'react';

type Props = {
  label: string;
  panelId: string;
  tabs: readonly { id: string; label: string }[];
  active: number;
  onSelect: (index: number) => void;
};

export function CatalogTabs({ label, panelId, tabs, active, onSelect }: Props) {
  return (
    <div role="tablist" aria-label={label} className="no-scrollbar flex w-full justify-between gap-1 overflow-x-auto border-b border-border sm:justify-start sm:gap-5 lg:gap-8">
      {tabs.map((format, index) => (
        <button key={format.id} type="button" role="tab" id={panelId + '-' + format.id}
          aria-controls={panelId} aria-selected={index === active} tabIndex={index === active ? 0 : -1}
          onClick={() => onSelect(index)}
          onKeyDown={event => {
            const keys: Record<string, number> = {
              ArrowLeft: (index + tabs.length - 1) % tabs.length,
              ArrowRight: (index + 1) % tabs.length,
              Home: 0, End: tabs.length - 1,
            };
            const next = keys[event.key];
            if (next === undefined) return;
            event.preventDefault();
            onSelect(next);
            document.getElementById(panelId + '-' + tabs[next].id)?.focus();
          }}
          className={(tabs.length > 3 ? 'max-[374px]:text-xs ' : '') + 'min-h-11 min-w-11 shrink-0 whitespace-nowrap border-b-2 text-sm font-semibold transition-colors focus-visible:-outline-offset-2 lg:text-base ' +
            (index === active ? 'border-accent text-accent' : 'border-transparent text-muted hover:text-ink')}>
          {format.label}
        </button>
      ))}
    </div>
  );
}
