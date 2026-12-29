import { useApp } from './ui';

export function SoundToggle({ className = '' }: { className?: string }) {
  const { settings, updateSettings } = useApp();
  return (
    <button className={`btn-ghost !px-3 ${className}`} onClick={() => updateSettings({ sound: !settings.sound })}
      aria-pressed={settings.sound} aria-label={settings.sound ? 'Turn sounds off' : 'Turn sounds on'} data-testid="sound-toggle">
      {settings.sound ? '🔊' : '🔇'}<span className="text-xs">{settings.sound ? 'Sounds on' : 'Sounds off'}</span>
    </button>
  );
}
