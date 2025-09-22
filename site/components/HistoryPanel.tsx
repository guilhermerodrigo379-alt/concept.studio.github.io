import React from 'react';
import { GenerationHistoryItem } from '../types';

interface HistoryPanelProps {
  history: GenerationHistoryItem[];
  onHistoryClick: (item: GenerationHistoryItem) => void;
}

export const HistoryPanel: React.FC<HistoryPanelProps> = ({ history, onHistoryClick }) => {
  if (history.length === 0) {
    return null;
  }

  return (
    <div className="space-y-3 p-4 bg-gray-900/50 rounded-lg">
      <h3 className="text-sm font-semibold text-gray-300">Histórico de Geração</h3>
      <div className="grid grid-cols-4 gap-2">
        {history.map((item, index) => (
          <div
            key={index}
            className="aspect-square rounded-md overflow-hidden cursor-pointer group relative"
            onClick={() => onHistoryClick(item)}
            title={`Prompt: "${item.prompt}"`}
          >
            <img
              src={item.imageUrl}
              alt={`History item ${index + 1}`}
              className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-110"
            />
            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity duration-200" />
          </div>
        ))}
      </div>
    </div>
  );
};