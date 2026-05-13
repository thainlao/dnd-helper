import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BattleState, Character, GameState, Position, Team } from './types';
import { ToastContainer, toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import './styles.css';

type DraftCharacter = Omit<Character, 'position' | 'stats'> & {
  position?: Position | null;

  maxHp: number | '';
  hp: number | '';
  armorClass: number | '';
  initiative: number | '';
  level: number | '';
  speed: number | '';

  stats: {
    [K in keyof Character['stats']]: number | '';
  };
};

type LogEntry = {
  id: string;
  text: string;
  at: string;
};

const STORAGE_KEY = 'dnd-master-platform-state-v1';

const statLabels: Array<keyof Character['stats']> = [
  'strength',
  'dexterity',
  'constitution',
  'intelligence',
  'wisdom',
  'charisma',
];

const statLabelNames: Record<keyof Character['stats'], string> = {
  strength: 'Сила',
  dexterity: 'Ловкость',
  constitution: 'Выносливость',
  intelligence: 'Интеллект',
  wisdom: 'Мудрость',
  charisma: 'Харизма',
};

const emptyBattle: BattleState = {
  round: 1,
  active: false,
  turnIndex: 0,
};

const sampleCharacters: Character[] = [
  {
    id: makeId(),
    name: 'Ardyn Vale',
    race: 'Human',
    className: 'Fighter',
    subclass: 'Battle Master',
    level: 4,
    team: 'party',
    maxHp: 38,
    hp: 38,
    armorClass: 17,
    initiative: 2,
    speed: 30,
    inventory: 'Longsword, Shield, Potion of Healing',
    notes: 'Frontliner',
    comment: 'Tank and opener',
    color: '#7c3aed',
    stats: {
      strength: 16,
      dexterity: 12,
      constitution: 16,
      intelligence: 10,
      wisdom: 11,
      charisma: 13,
    },
    position: { x: 180, y: 260 },
  },
  {
    id: makeId(),
    name: 'Nyra Moonwhisper',
    race: 'Elf',
    className: 'Wizard',
    subclass: 'Evocation',
    level: 4,
    team: 'party',
    maxHp: 24,
    hp: 24,
    armorClass: 13,
    initiative: 4,
    speed: 30,
    inventory: 'Spellbook, Wand, Arcane focus',
    notes: 'Ranged damage',
    comment: 'Keep behind cover',
    color: '#0f766e',
    stats: {
      strength: 8,
      dexterity: 14,
      constitution: 12,
      intelligence: 18,
      wisdom: 13,
      charisma: 10,
    },
    position: { x: 300, y: 180 },
  },
  {
    id: makeId(),
    name: 'Goblin Cutthroat',
    race: 'Goblin',
    className: 'Rogue',
    subclass: 'Assassin',
    level: 2,
    team: 'enemy',
    maxHp: 16,
    hp: 16,
    armorClass: 15,
    initiative: 5,
    speed: 35,
    inventory: 'Dagger, Smoke bomb',
    notes: 'Ambusher',
    comment: 'Focus the healer',
    color: '#b45309',
    stats: {
      strength: 10,
      dexterity: 16,
      constitution: 10,
      intelligence: 8,
      wisdom: 8,
      charisma: 8,
    },
    position: { x: 760, y: 210 },
  },
  {
    id: makeId(),
    name: 'Orc Brute',
    race: 'Orc',
    className: 'Barbarian',
    subclass: 'Berserker',
    level: 3,
    team: 'enemy',
    maxHp: 42,
    hp: 42,
    armorClass: 14,
    initiative: 1,
    speed: 30,
    inventory: 'Greataxe, Bone charm',
    notes: 'Heavy melee',
    comment: 'Charges the closest target',
    color: '#dc2626',
    stats: {
      strength: 18,
      dexterity: 10,
      constitution: 16,
      intelligence: 8,
      wisdom: 9,
      charisma: 8,
    },
    position: { x: 860, y: 360 },
  },
];

function makeId() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `id-${Math.random().toString(36).slice(2, 10)}-${Date.now()}`;
}

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function createEmptyCharacter(team: Team = 'party'): Character {
  return {
    id: makeId(),
    name: '',
    race: '',
    className: '',
    subclass: '',
    level: 1,
    team,
    maxHp: 10,
    hp: 10,
    armorClass: 10,
    initiative: 0,
    speed: 30,
    inventory: '',
    notes: '',
    comment: '',
    color: team === 'party' ? '#2563eb' : '#dc2626',
    stats: {
      strength: 10,
      dexterity: 10,
      constitution: 10,
      intelligence: 10,
      wisdom: 10,
      charisma: 10,
    },
    position: null,
  };
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

function teamLabel(team: Team) {
  return team === 'party' ? 'Союзник' : 'Враг';
}

function toDraft(character: any): any {
  return deepClone(character) as DraftCharacter;
}

function isValidGameState(candidate: unknown): candidate is GameState {
  if (!candidate || typeof candidate !== 'object') return false;
  const obj = candidate as GameState;
  return Array.isArray(obj.characters) && typeof obj.battle === 'object' && obj.battle !== null;
}

function safeParseJSON(text: string): GameState | null {
  try {
    const parsed: unknown = JSON.parse(text);
    if (!isValidGameState(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function App() {
  const [characters, setCharacters] = useState<Character[]>(() => sampleCharacters);
  const [battle, setBattle] = useState<BattleState>(emptyBattle);
  const [selectedId, setSelectedId] = useState<string>(sampleCharacters[0]?.id ?? '');
  const [draft, setDraft] = useState<Character>(() => deepClone(sampleCharacters[0] ?? createEmptyCharacter()));
  const [log, setLog] = useState<LogEntry[]>([
    {
      id: makeId(),
      text: 'Платформа готова. Добавьте персонажей или загрузите JSON.',
      at: new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const battlefieldRef = useRef<HTMLDivElement | null>(null);
  const [battlefieldHover, setBattlefieldHover] = useState(false);
  const autosaveTimeout = useRef<number | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return;
    const parsed = safeParseJSON(saved);
    if (!parsed) return;
    setCharacters(parsed.characters.length ? parsed.characters : sampleCharacters);
    setBattle(parsed.battle ?? emptyBattle);
    const first = parsed.characters[0] ?? sampleCharacters[0];
    if (first) {
      setSelectedId(first.id);
      setDraft(toDraft(first));
    }
  }, []);

  useEffect(() => {
    const payload: GameState = { characters, battle };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  }, [characters, battle]);

  const selectedCharacter = useMemo(
    () => characters.find((character) => character.id === selectedId) ?? null,
    [characters, selectedId],
  );

  const combatants = useMemo(() => {
    return [...characters]
      .filter((character) => character.position)
      .sort((a, b) => {
        if (b.initiative !== a.initiative) return b.initiative - a.initiative;
        if (b.stats.dexterity !== a.stats.dexterity) return b.stats.dexterity - a.stats.dexterity;
        return a.name.localeCompare(b.name);
      });
  }, [characters]);

  const activeCombatant = combatants[battle.turnIndex % combatants.length] ?? null;

  useEffect(() => {
    if (!selectedCharacter) return;
    setDraft(toDraft(selectedCharacter));
  }, [selectedCharacter]);

  function pushLog(text: string, type: 'info' | 'success' | 'error' = 'info') {
    setLog((current) => {
      const updated = [
        {
          id: makeId(),
          text,
          at: new Date().toLocaleTimeString('ru-RU', {
            hour: '2-digit',
            minute: '2-digit',
          }),
        },
        ...current,
      ];

      return updated.slice(0, 100);
    });

    if (type === 'success') {
      toast.success(text);
    } else if (type === 'error') {
      toast.error(text);
    } else {
      toast.info(text);
    }
  }

  function updateDraft<K extends keyof Character>(key: K, value: Character[K]) {
    setDraft((current) => {
      const updated = { ...current, [key]: value };

      if (autosaveTimeout.current) {
        clearTimeout(autosaveTimeout.current);
      }

      autosaveTimeout.current = window.setTimeout(() => {
        autoSaveDraft(updated);
      }, 500);

      return updated;
    });
  }

function updateDraftStat(
  key: keyof Character['stats'],
  value: string,
) {
  if (value === '') {
    setDraft((current) => ({
      ...current,
      stats: {
        ...current.stats,
        [key]: '',
      },
    }));
    return;
  }

  if (!/^-?\d+$/.test(value)) {
    return;
  }

  const parsed = Number(value);

  setDraft((current) => {
    const updated = {
      ...current,
      stats: {
        ...current.stats,
        [key]: parsed,
      },
    };

    if (autosaveTimeout.current) {
      clearTimeout(autosaveTimeout.current);
    }

    autosaveTimeout.current = window.setTimeout(() => {
      autoSaveDraft(updated as Character);
    }, 500);

    return updated;
  });
}

  function addNewCharacter(team: Team) {
    const fresh = createEmptyCharacter(team);
    setCharacters((current) => [...current, fresh]);
    setSelectedId(fresh.id);
    setDraft(toDraft(fresh));
    pushLog(`Создан новый персонаж: ${teamLabel(team)}.`, 'success');
  }

  function saveDraft() {
    if (!draft.name.trim()) {
      pushLog('Имя персонажа не может быть пустым.');
      return;
    }

    const cleaned: Character = {
      ...draft,
      name: draft.name.trim(),
      race: draft.race.trim(),
      className: draft.className.trim(),
      subclass: draft.subclass.trim(),
      inventory: draft.inventory.trim(),
      notes: draft.notes.trim(),
      comment: draft.comment.trim(),
      hp: clamp(Number(draft.hp) || 0, 0, Number(draft.maxHp) || 1),
      maxHp: Math.max(1, Number(draft.maxHp) || 1),
      armorClass: Math.max(0, Number(draft.armorClass) || 0),
      initiative: Number(draft.initiative) || 0,
      level: Math.max(1, Number(draft.level) || 1),
      speed: Math.max(0, Number(draft.speed) || 0),
      color: draft.color || (draft.team === 'party' ? '#2563eb' : '#dc2626'),
    };

    setCharacters((current) => {
      const exists = current.some((character) => character.id === cleaned.id);
      if (exists) {
        return current.map((character) => (character.id === cleaned.id ? cleaned : character));
      }
      return [...current, cleaned];
    });

    setSelectedId(cleaned.id);
    setDraft(toDraft(cleaned));
    pushLog(`Сохранён ${cleaned.name}.`);
  }

  function autoSaveDraft(nextDraft?: Character) {
    const source = nextDraft ?? draft;

    if (!source.name.trim()) return;

    const cleaned: Character = {
      ...source,
      name: source.name.trim(),
      race: source.race.trim(),
      className: source.className.trim(),
      subclass: source.subclass.trim(),
      inventory: source.inventory.trim(),
      notes: source.notes.trim(),
      comment: source.comment.trim(),
      hp: clamp(Number(source.hp) || 0, 0, Number(source.maxHp) || 1),
      maxHp: Math.max(1, Number(source.maxHp) || 1),
      armorClass: Math.max(0, Number(source.armorClass) || 0),
      initiative: Number(source.initiative) || 0,
      level: Math.max(1, Number(source.level) || 1),
      speed: Math.max(0, Number(source.speed) || 0),
      color: source.color || (source.team === 'party' ? '#2563eb' : '#dc2626'),
    };

    setCharacters((current) => {
      const exists = current.some((c) => c.id === cleaned.id);

      if (exists) {
        return current.map((c) => (c.id === cleaned.id ? cleaned : c));
      }

      return [...current, cleaned];
    });

    setSelectedId(cleaned.id);
  }

  function deleteCharacter(id: string) {
    setCharacters((current) => current.filter((character) => character.id !== id));
    if (selectedId === id) {
      const fallback = characters.find((character) => character.id !== id) ?? null;
      if (fallback) {
        setSelectedId(fallback.id);
        setDraft(toDraft(fallback));
      } else {
        const fresh = createEmptyCharacter();
        setSelectedId(fresh.id);
        setDraft(fresh);
      }
    }
    pushLog('Персонаж удалён.');
  }

  function duplicateCharacter(id: string) {
    const source = characters.find((character) => character.id === id);
    if (!source) return;
    const clone: Character = {
      ...deepClone(source),
      id: makeId(),
      name: `${source.name} copy`,
      position: source.position ? { x: source.position.x + 24, y: source.position.y + 24 } : null,
    };
    setCharacters((current) => [...current, clone]);
    setSelectedId(clone.id);
    setDraft(toDraft(clone));
    pushLog(`Создана копия ${source.name}.`);
  }

  function resetForm() {
    const fallback = selectedCharacter ?? createEmptyCharacter();
    setDraft(toDraft(fallback));
  }

  function selectCharacter(id: string) {
    const found = characters.find((character) => character.id === id);
    if (!found) return;
    setSelectedId(id);
    setDraft(toDraft(found));
  }

  function addOrMoveOnField(characterId: string, position: Position) {
    setCharacters((current) =>
      current.map((character) =>
        character.id === characterId
          ? {
              ...character,
              position: {
                x: clamp(position.x, 24, 976),
                y: clamp(position.y, 24, 560),
              },
            }
          : character,
      ),
    );
    const moved = characters.find((character) => character.id === characterId);
    if (moved) {
      pushLog(`${moved.name} перемещён на поле боя.`);
    }
  }

  function handleFieldDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setBattlefieldHover(false);
    const characterId = event.dataTransfer.getData('application/x-character-id') || event.dataTransfer.getData('text/plain');
    if (!characterId) return;
    const rect = battlefieldRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    addOrMoveOnField(characterId, { x, y });
    setSelectedId(characterId);
  }

  function handleBattlefieldAdd(characterId: string) {
    const rect = battlefieldRef.current?.getBoundingClientRect();
    const existing = characters.find((character) => character.id === characterId);
    if (!existing) return;
    const nextPosition = existing.position ?? {
      x: rect ? rect.width / 2 + (existing.team === 'party' ? -120 : 120) : 400,
      y: rect ? rect.height / 2 : 280,
    };
    addOrMoveOnField(characterId, nextPosition);
    setSelectedId(characterId);
  }

  function handleTokenDragStart(event: React.DragEvent<HTMLButtonElement>, characterId: string) {
    event.dataTransfer.setData('application/x-character-id', characterId);
    event.dataTransfer.setData('text/plain', characterId);
    event.dataTransfer.effectAllowed = 'move';
  }

  function handleBoardDropZoneDragOver(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setBattlefieldHover(true);
  }

  function saveToFile() {
    const payload: GameState = { characters, battle };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dnd-master-save-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushLog('JSON выгружен.');
  }

  async function loadFromFile(file: File | null) {
    if (!file) return;
    const text = await file.text();
    const parsed = safeParseJSON(text);
    if (!parsed) {
      pushLog('Неверный JSON-файл.');
      return;
    }
    setCharacters(parsed.characters.length ? parsed.characters : []);
    setBattle(parsed.battle ?? emptyBattle);
    const first = parsed.characters[0] ?? null;
    if (first) {
      setSelectedId(first.id);
      setDraft(toDraft(first));
    }
    pushLog('Игра загружена из JSON.');
  }

  function clearBattle() {
    setCharacters((current) => current.map((character) => ({ ...character, position: null })));
    setBattle(emptyBattle);
    pushLog('Поле боя очищено.');
  }

  function nextTurn() {
    if (!combatants.length) {
      pushLog('Нет участников боя на поле.');
      return;
    }
    setBattle((current) => {
      const nextIndex = current.active ? (current.turnIndex + 1) % combatants.length : 0;
      const nextRound = current.active && nextIndex === 0 ? current.round + 1 : current.round;
      return {
        ...current,
        active: true,
        turnIndex: nextIndex,
        round: nextRound,
      };
    });
    pushLog('Следующий ход.');
  }

  function toggleCombat() {
    setBattle((current) => ({ ...current, active: !current.active }));
    pushLog(battle.active ? 'Бой остановлен.' : 'Бой запущен.');
  }

  function adjustHp(id: string, delta: number) {
    setCharacters((current) =>
      current.map((character) =>
        character.id === id
          ? {
              ...character,
              hp: clamp(character.hp + delta, 0, character.maxHp),
            }
          : character,
      ),
    );
  }

function handleNumberInput<T extends keyof Character>(
  key: T,
  value: string,
  min?: number,
) {
  if (value === '') {
    setDraft((current) => ({
      ...current,
      [key]: '',
    }));
    return;
  }

  if (!/^-?\d+$/.test(value)) {
    return;
  }

  let parsed = Number(value);

  if (typeof min === 'number') {
    parsed = Math.max(min, parsed);
  }

  updateDraft(key, parsed as Character[T]);
}

  const partyCount = characters.filter((character) => character.team === 'party').length;
  const enemyCount = characters.filter((character) => character.team === 'enemy').length;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">D&D master control</p>
          <h1>Платформа управления персонажами, боем и сохранениями</h1>
          <p className="subtitle">
            Редактируйте героев и врагов, расставляйте их на карте, следите за инициативой и выгружайте игру в JSON.
          </p>
        </div>
        <div className="top-actions">
          <button className="button button-ghost" onClick={() => addNewCharacter('party')}>
            + Герой
          </button>
          <button className="button button-ghost" onClick={() => addNewCharacter('enemy')}>
            + Враг
          </button>
          <label className="button button-ghost file-button">
            Загрузить игру
            <input type="file" accept="application/json" onChange={(e) => void loadFromFile(e.target.files?.[0] ?? null)} />
          </label>
          <button className="button button-primary" onClick={saveToFile}>
            Сохранить игру
          </button>
        </div>
      </header>

      <section className="stats-row">
        <article className="stat-card">
          <span>Персонажи</span>
          <strong>{characters.length}</strong>
        </article>
        <article className="stat-card">
          <span>Союзники</span>
          <strong>{partyCount}</strong>
        </article>
        <article className="stat-card">
          <span>Враги</span>
          <strong>{enemyCount}</strong>
        </article>
        <article className="stat-card">
          <span>Раунд</span>
          <strong>{battle.round}</strong>
        </article>
      </section>

      <main className="workspace">
        <aside className="panel roster-panel">
          <div className="panel-header">
            <div>
              <h2>Список персонажей</h2>
              <p>Перетаскивайте на поле боя или выбирайте для редактирования.</p>
            </div>
          </div>
          <div className="roster-list">
            {characters.map((character) => {
              const isActive = character.id === selectedId;
              return (
                <article
                  key={character.id}
                  className={`roster-card ${isActive ? 'active' : ''}`}
                  draggable
                  onDragStart={(e) => handleTokenDragStart(e, character.id)}
                  onClick={() => selectCharacter(character.id)}
                >
                  <div className="roster-left">
                    <div className="token-mini" style={{ background: character.color }}>
                      {initials(character.name) || '??'}
                    </div>
                    <div>
                      <h3>{character.name || 'Без имени'}</h3>
                      <p>
                        {character.race || 'Race'} • {character.className || 'Class'}
                      </p>
                      <span className={`team-pill ${character.team}`}>{teamLabel(character.team)}</span>
                    </div>
                  </div>
                  <div className="roster-right">
                    <span>HP {character.hp}/{character.maxHp}</span>
                    <span>AC {character.armorClass}</span>
                    <span>Init {character.initiative}</span>
                  </div>
                  <div className="card-actions">
                    <button className="chip" onClick={(e) => { e.stopPropagation(); handleBattlefieldAdd(character.id); }}>
                      На поле
                    </button>
                    <button className="chip" onClick={(e) => { e.stopPropagation(); duplicateCharacter(character.id); }}>
                      Копия
                    </button>
                    <button className="chip danger" onClick={(e) => { e.stopPropagation(); deleteCharacter(character.id); }}>
                      Удалить
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </aside>

        <section className="panel battlefield-panel">
<div className="panel-header battlefield-header">
  <div>
    <div className="battle-title-row">
      <div>
        <h2>Поле боя</h2>
        <p>Drag & drop, свободное позиционирование, очередь по инициативе.</p>
      </div>

      {battle.active && activeCombatant && (
        <div
          className={`current-turn-badge ${activeCombatant.team}`}
          style={{ borderColor: activeCombatant.color }}
        >
          <span className="turn-label">Сейчас ход</span>

          <div className="turn-character">
            <div
              className="turn-avatar"
              style={{ background: activeCombatant.color }}
            >
              {initials(activeCombatant.name)}
            </div>

            <div className="turn-info">
              <strong>{activeCombatant.name}</strong>
              <span>
                HP {activeCombatant.hp}/{activeCombatant.maxHp}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  </div>

  <div className="battle-controls">
    <button className="button button-ghost" onClick={toggleCombat}>
      {battle.active ? 'Пауза' : 'Старт боя'}
    </button>

    <button className="button button-ghost" onClick={nextTurn}>
      Следующий ход
    </button>

    <button className="button button-ghost" onClick={clearBattle}>
      Очистить
    </button>
  </div>
</div>

          <div className="battle-info">
            <span>Статус: {battle.active ? 'идёт' : 'на паузе'}</span>
            <span>Активный: {activeCombatant?.name ?? '—'}</span>
            <span>Участников: {combatants.length}</span>
          </div>

          <div
            ref={battlefieldRef}
            className={`battlefield ${battlefieldHover ? 'hover' : ''}`}
            onDrop={handleFieldDrop}
            onDragOver={handleBoardDropZoneDragOver}
            onDragLeave={() => setBattlefieldHover(false)}
          >
            <div className="grid-overlay" />
            {characters
              .filter((character) => character.position)
              .map((character, index) => {
                const isTurn = activeCombatant?.id === character.id;
                const position = character.position as Position;
                return (
                  <button
                    key={character.id}
                    className={`battle-token ${isTurn ? 'active' : ''}`}
                    style={{ left: position.x, top: position.y, background: character.color }}
                    draggable
                    onDragStart={(e) => handleTokenDragStart(e, character.id)}
                    onClick={() => selectCharacter(character.id)}
                    title={character.comment || character.name}
                  >
                    <span>{initials(character.name) || '?'}</span>
                    <small>{index + 1}</small>
                    <div className="token-tooltip">
                      <strong>{character.name}</strong>
                      <span>HP {character.hp}/{character.maxHp}</span>
                      <span>Init {character.initiative}</span>
                    </div>
                  </button>
                );
              })}
          </div>

          <div className="initiative-panel">
            <div className="panel-header compact">
              <div>
                <h3>Порядок инициативы</h3>
                <p>Автосортировка по инициативе и ловкости.</p>
              </div>
            </div>
            <div className="initiative-list">
              {combatants.length ? (
                combatants.map((character, index) => (
                  <div key={character.id} className={`initiative-row ${activeCombatant?.id === character.id ? 'active' : ''}`}>
                    <span className="initiative-index">{index + 1}</span>
                    <div>
                      <strong>{character.name}</strong>
                      <p>{character.comment || character.notes || 'Без комментария'}</p>
                    </div>
                    <div className="initiative-meta">
                      <span>Init {character.initiative}</span>
                      <span>HP {character.hp}/{character.maxHp}</span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="empty-state">Перетащите хотя бы одного персонажа на поле боя.</div>
              )}
            </div>
          </div>
        </section>

        <aside className="panel editor-panel">
          <div className="panel-header">
            <div>
              <h2>Редактор</h2>
              <p>Все основные характеристики D&D в одном месте.</p>
            </div>
          </div>

          <div className="editor-form">
            <div className="form-grid">
              <label>
                Имя
                <input value={draft.name} onChange={(e) => updateDraft('name', e.target.value)} />
              </label>
              <label>
                Раса
                <input value={draft.race} onChange={(e) => updateDraft('race', e.target.value)} />
              </label>
              <label>
                Класс
                <input value={draft.className} onChange={(e) => updateDraft('className', e.target.value)} />
              </label>
              <label>
                Подкласс
                <input value={draft.subclass} onChange={(e) => updateDraft('subclass', e.target.value)} />
              </label>
              <label>
                Уровень
                <input type="number" min={1} value={draft.level} onChange={(e) => updateDraft('level', Number(e.target.value))} />
              </label>
              <label>
                Команда
                <select value={draft.team} onChange={(e) => updateDraft('team', e.target.value as Team)}>
                  <option value="party">Союзник</option>
                  <option value="enemy">Враг</option>
                </select>
              </label>
            </div>

            <div className="form-grid stats-grid">
<label>
  HP max
  <input
    type="text"
    inputMode="numeric"
    value={draft.maxHp}
    onChange={(e) => handleNumberInput('maxHp', e.target.value, 1)}
  />
</label>

<label>
  HP
  <input
    type="text"
    inputMode="numeric"
    value={draft.hp}
    onChange={(e) => handleNumberInput('hp', e.target.value, 0)}
  />
</label>

<label>
  Броня
  <input
    type="text"
    inputMode="numeric"
    value={draft.armorClass}
    onChange={(e) => handleNumberInput('armorClass', e.target.value, 0)}
  />
</label>

<label>
  Инициатива
  <input
    type="text"
    inputMode="numeric"
    value={draft.initiative}
    onChange={(e) => handleNumberInput('initiative', e.target.value)}
  />
</label>

<label>
  Скорость
  <input
    type="text"
    inputMode="numeric"
    value={draft.speed}
    onChange={(e) => handleNumberInput('speed', e.target.value, 0)}
  />
</label>
              <label>
                Цвет
                <input className='input-color' type="color" value={draft.color} onChange={(e) => updateDraft('color', e.target.value)} />
              </label>
            </div>

            <div className="attributes-card">
              <div className="attributes-title">Характеристики</div>

              <div className="attributes-grid">
                {statLabels.map((key) => (
                  <label key={key}>
                    {statLabelNames[key]}

                    <input
                      type="text"
                      inputMode="numeric"
                      value={draft.stats[key]}
                      onChange={(e) => updateDraftStat(key, e.target.value)}
                    />
                  </label>
                ))}
              </div>
            </div>

            <label>
              Инвентарь
              <textarea rows={3} value={draft.inventory} onChange={(e) => updateDraft('inventory', e.target.value)} />
            </label>
            <label>
              Заметки
              <textarea rows={3} value={draft.notes} onChange={(e) => updateDraft('notes', e.target.value)} />
            </label>
            <label>
              Комментарий для боя
              <textarea rows={3} value={draft.comment} onChange={(e) => updateDraft('comment', e.target.value)} />
            </label>
          </div>

          <div className="editor-actions">
            <button className="button button-primary" onClick={saveDraft}>
              Сохранить
            </button>
            <button className="button button-ghost" onClick={resetForm}>
              Сбросить
            </button>
            <button className="button button-ghost" onClick={() => selectCharacter(selectedCharacter?.id ?? '')}>
              К текущему
            </button>
          </div>

          {selectedCharacter ? (
            <div className="detail-card">
              <div className="detail-head">
                <div>
                  <h3>{selectedCharacter.name}</h3>
                  <p>{selectedCharacter.race} • {selectedCharacter.className}</p>
                </div>
                <span className={`team-pill ${selectedCharacter.team}`}>{teamLabel(selectedCharacter.team)}</span>
              </div>
              <div className="detail-grid">
                <div>
                  <span>HP</span>
                  <strong>{selectedCharacter.hp}/{selectedCharacter.maxHp}</strong>
                </div>
                <div>
                  <span>AC</span>
                  <strong>{selectedCharacter.armorClass}</strong>
                </div>
                <div>
                  <span>Init</span>
                  <strong>{selectedCharacter.initiative}</strong>
                </div>
                <div>
                  <span>Speed</span>
                  <strong>{selectedCharacter.speed}</strong>
                </div>
              </div>
              <div className="hp-controls">
                <button className="chip" onClick={() => adjustHp(selectedCharacter.id, -1)}>-1 HP</button>
                <button className="chip" onClick={() => adjustHp(selectedCharacter.id, -5)}>-5 HP</button>
                <button className="chip" onClick={() => adjustHp(selectedCharacter.id, 5)}>+5 HP</button>
                <button className="chip" onClick={() => adjustHp(selectedCharacter.id, 1)}>+1 HP</button>
              </div>
            </div>
          ) : null}
        </aside>
      </main>

      <section className="panel log-panel compact-log-panel">
        <div className="panel-header compact">
          <div>
            <h2>Журнал событий</h2>
            <p>Все важные изменения можно быстро отследить.</p>
          </div>
        </div>
        <div className="log-list">
          {log.map((entry) => (
          <div key={entry.id} className="log-item">
            <div className="log-time">{entry.at}</div>
            <div className="log-text">{entry.text}</div>
          </div>
          ))}
        </div>
      </section>

    <ToastContainer
      position="bottom-right"
      autoClose={2500}
      theme="dark"
      newestOnTop
    />
    </div>
  );
}

export default App;
