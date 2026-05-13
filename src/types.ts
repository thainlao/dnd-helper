export type Team = 'party' | 'enemy';

export type CharacterStats = {
  strength: number;
  dexterity: number;
  constitution: number;
  intelligence: number;
  wisdom: number;
  charisma: number;
};

export type Position = {
  x: number;
  y: number;
};

export type Character = {
  id: string;
  name: string;
  race: string;
  className: string;
  subclass: string;
  level: number;
  team: Team;
  maxHp: number;
  hp: number;
  armorClass: number;
  initiative: number;
  speed: number;
  inventory: string;
  notes: string;
  comment: string;
  color: string;
  stats: CharacterStats;
  position: Position | null;
};

export type BattleState = {
  round: number;
  active: boolean;
  turnIndex: number;
};

export type GameState = {
  characters: Character[];
  battle: BattleState;
};
