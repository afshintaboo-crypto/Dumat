import React, { useState } from 'react';
import {
  Backpack,
  Coins,
  Gem,
  Minus,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  CharacterSheet,
  ComputedCharacter,
  CurrencyPouch,
  InventoryItem,
  ItemCategory,
} from '../../types/codex';
import { OrnateCard } from '../FantasyArt';
import { ITEM_CATEGORY_FA, translateRarity } from '../../i18n/dndTerms';
import { useI18n } from '../../i18n/I18nContext';

interface InventoryWealthPanelProps {
  sheet: CharacterSheet;
  computed: ComputedCharacter;
  onUpdateSheet: (
    updater: (prev: CharacterSheet) => CharacterSheet,
    summary: string,
    immediate?: boolean,
  ) => void;
}

const COINS: Array<{ key: keyof CurrencyPouch; label: string; faLabel: string; color: string }> = [
  { key: 'pp', label: 'PP', faLabel: 'پلاتین', color: 'text-zinc-200 border-zinc-400/40' },
  { key: 'gp', label: 'GP', faLabel: 'طلا', color: 'text-amber-300 border-amber-400/50' },
  { key: 'ep', label: 'EP', faLabel: 'الکتروم', color: 'text-cyan-200 border-cyan-400/40' },
  { key: 'sp', label: 'SP', faLabel: 'نقره', color: 'text-slate-300 border-slate-400/40' },
  { key: 'cp', label: 'CP', faLabel: 'مس', color: 'text-orange-300 border-orange-400/40' },
];

export function InventoryWealthPanel({
  sheet,
  computed,
  onUpdateSheet,
}: InventoryWealthPanelProps) {
  const { lang, isFa, t, trEntry } = useI18n();
  const [filterCat, setFilterCat] = useState<'all' | ItemCategory>('all');
  const [showAddItem, setShowAddItem] = useState(false);
  const [itemName, setItemName] = useState('');
  const [itemCat, setItemCat] = useState<ItemCategory>('gear');
  const [itemQty, setItemQty] = useState('1');
  const [itemWeight, setItemWeight] = useState('1');
  const [itemRarity, setItemRarity] = useState('Common');
  const [itemReqAttune, setItemReqAttune] = useState(false);
  const [itemNotes, setItemNotes] = useState('');

  function handleAddItem(e: React.FormEvent) {
    e.preventDefault();
    if (!itemName.trim()) return;
    const newItem: InventoryItem = {
      id: crypto.randomUUID(),
      name: itemName.trim(),
      category: itemCat,
      quantity: Math.max(1, Math.trunc(Number(itemQty) || 1)),
      weight: Math.max(0, Number(itemWeight) || 0),
      equipped: itemCat === 'weapon' || itemCat === 'armor',
      requiresAttunement: itemReqAttune,
      attuned: false,
      rarity: itemRarity.trim() || 'Common',
      notes: itemNotes.trim(),
    };

    onUpdateSheet(
      (prev) => ({ ...prev, inventory: [...prev.inventory, newItem] }),
      `Added item: ${newItem.name}`,
      true,
    );
    setItemName('');
    setItemNotes('');
    setShowAddItem(false);
  }

  const totalWeight = sheet.inventory.reduce(
    (sum, item) => sum + (item.weight || 0) * (item.quantity || 1),
    0,
  );

  const visibleItems = sheet.inventory.filter(
    (item) => filterCat === 'all' || item.category === filterCat,
  );

  return (
    <div className="flex flex-col gap-4">
      {/* CURRENCY & ATTUNEMENT */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <OrnateCard className="lg:col-span-8 p-4" glow="gold">
          <h3 className="font-display text-sm font-bold uppercase tracking-wider text-amber-200 mb-3 flex items-center gap-2">
            <Coins className="w-4 h-4 text-amber-300" />
            {t('coinPouchTitle')}
          </h3>
          <div className="grid grid-cols-5 gap-2">
            {COINS.map((coin) => (
              <div
                key={coin.key}
                className={`rounded-xl bg-black/45 border p-2.5 text-center ${coin.color}`}
              >
                <div className="text-[11px] font-display font-bold uppercase">
                  {isFa ? coin.faLabel : coin.label}
                </div>
                <input
                  type="number"
                  min={0}
                  value={sheet.currency[coin.key]}
                  onChange={(e) => {
                    const val = Math.max(0, Math.trunc(Number(e.target.value) || 0));
                    onUpdateSheet(
                      (prev) => ({
                        ...prev,
                        currency: { ...prev.currency, [coin.key]: val },
                      }),
                      `Updated ${coin.label} currency`,
                    );
                  }}
                  className="mt-1 w-full rounded bg-black/60 border border-white/10 py-1 text-center font-mono-num text-base font-bold text-amber-100 focus:outline-none focus:border-amber-400"
                />
              </div>
            ))}
          </div>
        </OrnateCard>

        <OrnateCard className="lg:col-span-4 p-4 flex flex-col justify-between" glow="violet">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold uppercase tracking-wider text-violet-200 flex items-center gap-2">
              <Gem className="w-4 h-4 text-violet-300" />
              {t('attunementTitle')}
            </h3>
            <span className="font-mono-num text-sm font-bold text-amber-200">
              {computed.attunementUsed} / {computed.attunementMax}
            </span>
          </div>
          <div className="flex items-center gap-2 my-3">
            {Array.from({ length: Math.max(3, computed.attunementMax) }).map((_, idx) => (
              <span
                key={idx}
                className={`flex-1 h-3 rounded-full border transition ${
                  idx < computed.attunementUsed
                    ? 'bg-violet-400 border-violet-200 shadow-[0_0_10px_rgba(167,139,250,0.45)]'
                    : 'bg-black/50 border-zinc-700'
                }`}
              />
            ))}
          </div>
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>{t('carriedWeight', { weight: totalWeight.toFixed(1) })}</span>
            <label className="flex items-center gap-1">
              {isFa ? 'حداکثر:' : 'Max:'}
              <input
                type="number"
                min={0}
                max={12}
                placeholder="3"
                value={sheet.attunementMaxOverride ?? ''}
                onChange={(e) =>
                  onUpdateSheet(
                    (prev) => ({
                      ...prev,
                      attunementMaxOverride:
                        e.target.value === ''
                          ? null
                          : Math.max(0, Math.trunc(Number(e.target.value))),
                    }),
                    'Updated max attunement slots',
                  )
                }
                className="w-10 rounded bg-black/60 border border-violet-400/30 text-center font-mono-num text-xs text-violet-100"
              />
            </label>
          </div>
        </OrnateCard>
      </div>

      {/* INVENTORY LIST */}
      <OrnateCard className="p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <h3 className="font-display text-sm font-bold uppercase tracking-wider text-amber-200 flex items-center gap-2">
            <Backpack className="w-4 h-4 text-emerald-300" />
            {t('equipmentTitle', { count: sheet.inventory.length })}
          </h3>

          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={filterCat}
              onChange={(e) => setFilterCat(e.target.value as 'all' | ItemCategory)}
              className="rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-xs text-zinc-200"
            >
              <option value="all">{t('allCategories')}</option>
              <option value="weapon">{isFa ? ITEM_CATEGORY_FA.weapon : 'Weapons'}</option>
              <option value="armor">{isFa ? ITEM_CATEGORY_FA.armor : 'Armor'}</option>
              <option value="magic">{isFa ? ITEM_CATEGORY_FA.magic : 'Magic Items'}</option>
              <option value="consumable">{isFa ? ITEM_CATEGORY_FA.consumable : 'Consumables'}</option>
              <option value="gear">{isFa ? ITEM_CATEGORY_FA.gear : 'Adventuring Gear'}</option>
              <option value="treasure">{isFa ? ITEM_CATEGORY_FA.treasure : 'Treasure'}</option>
            </select>
            <button
              type="button"
              onClick={() => setShowAddItem((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 text-xs font-semibold transition"
            >
              <Plus className="w-3.5 h-3.5" /> {t('addItem')}
            </button>
          </div>
        </div>

        {showAddItem && (
          <form
            onSubmit={handleAddItem}
            className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 mb-4 p-3.5 rounded-xl bg-black/50 border border-amber-500/25"
          >
            <input
              type="text"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder="Item name (e.g. Cloak of Elvenkind, Healing Potion)"
              className="sm:col-span-5 rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-xs text-amber-100"
            />
            <select
              value={itemCat}
              onChange={(e) => setItemCat(e.target.value as ItemCategory)}
              className="sm:col-span-3 rounded-lg bg-black/75 border border-amber-500/25 px-2 py-1.5 text-xs text-zinc-100"
            >
              <option value="weapon">Weapon</option>
              <option value="armor">Armor</option>
              <option value="magic">Magic Item</option>
              <option value="consumable">Consumable</option>
              <option value="gear">Gear</option>
              <option value="treasure">Treasure</option>
            </select>
            <input
              type="text"
              value={itemRarity}
              onChange={(e) => setItemRarity(e.target.value)}
              placeholder="Rarity"
              className="sm:col-span-2 rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-xs text-zinc-100"
            />
            <input
              type="number"
              min={1}
              value={itemQty}
              onChange={(e) => setItemQty(e.target.value)}
              placeholder="Qty"
              className="sm:col-span-1 rounded-lg bg-black/60 border border-amber-500/25 px-2 py-1.5 text-xs font-mono-num text-amber-100"
            />
            <input
              type="number"
              min={0}
              step="0.5"
              value={itemWeight}
              onChange={(e) => setItemWeight(e.target.value)}
              placeholder="lb"
              className="sm:col-span-1 rounded-lg bg-black/60 border border-amber-500/25 px-2 py-1.5 text-xs font-mono-num text-zinc-100"
            />
            <input
              type="text"
              value={itemNotes}
              onChange={(e) => setItemNotes(e.target.value)}
              placeholder="Properties, charges, or lore..."
              className="sm:col-span-7 rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-xs text-zinc-100"
            />
            <label className="sm:col-span-3 flex items-center gap-1.5 text-xs text-violet-200 px-2">
              <input
                type="checkbox"
                checked={itemReqAttune}
                onChange={(e) => setItemReqAttune(e.target.checked)}
              />
              Requires Attunement
            </label>
            <div className="sm:col-span-2 flex justify-end gap-2">
              <button
                type="submit"
                className="w-full px-3 py-1.5 rounded-lg bg-amber-500 text-black text-xs font-bold"
              >
                Save Item
              </button>
            </div>
          </form>
        )}

        {visibleItems.length === 0 ? (
          <p className="text-center py-6 text-xs text-zinc-500">{t('emptyPack')}</p>
        ) : (
          <div className="flex flex-col gap-2">
            {visibleItems.map((item) => {
              const trItem = trEntry(
                sheet.fa,
                `inv:${item.name.toLowerCase()}`,
                item.name,
                item.notes,
                item.name,
              );
              return (
                <div
                  key={item.id}
                  className="rounded-xl bg-black/40 border border-amber-500/15 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-amber-100">{trItem.name}</span>
                      <span className="px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300 text-[10px] uppercase">
                        {isFa ? ITEM_CATEGORY_FA[item.category] : item.category}
                      </span>
                      {item.rarity && item.rarity.toLowerCase() !== 'common' && (
                        <span className="px-1.5 py-0.5 rounded bg-violet-500/20 text-violet-200 text-[10px]">
                          <Sparkles className="w-2.5 h-2.5 inline me-0.5" />
                          {translateRarity(item.rarity, lang)}
                        </span>
                      )}
                      <span className="text-[11px] text-zinc-400 font-mono-num">
                        {item.weight} {isFa ? 'پوند' : 'lb ea'}
                      </span>
                    </div>
                    {trItem.desc && <p className="text-xs text-zinc-400 mt-1">{trItem.desc}</p>}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSheet(
                          (prev) => ({
                            ...prev,
                            inventory: prev.inventory.map((it) =>
                              it.id === item.id ? { ...it, equipped: !it.equipped } : it,
                            ),
                          }),
                          `${item.equipped ? 'Unequipped' : 'Equipped'} ${item.name}`,
                          true,
                        )
                      }
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold border transition ${
                        item.equipped
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                          : 'bg-black/45 border-zinc-700 text-zinc-400'
                      }`}
                    >
                      <ShieldCheck className="w-3 h-3" />
                      {item.equipped ? t('equipped') : isFa ? 'تجهیز کردن' : 'Equip'}
                    </button>

                    {item.requiresAttunement && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!item.attuned && computed.attunementUsed >= computed.attunementMax) {
                            return;
                          }
                          onUpdateSheet(
                            (prev) => ({
                              ...prev,
                              inventory: prev.inventory.map((it) =>
                                it.id === item.id ? { ...it, attuned: !it.attuned } : it,
                              ),
                            }),
                            `${item.attuned ? 'Unattuned' : 'Attuned to'} ${item.name}`,
                            true,
                          );
                        }}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold border transition ${
                          item.attuned
                            ? 'bg-violet-500/25 border-violet-400 text-violet-200'
                            : 'bg-black/45 border-zinc-700 text-zinc-400'
                        }`}
                      >
                        <Gem className="w-3 h-3" />
                        {item.attuned ? t('attuned') : isFa ? 'هم‌نوایی' : 'Attune'}
                      </button>
                    )}

                    <div className="flex items-center gap-1 bg-black/50 border border-zinc-800 rounded-lg px-1.5 py-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSheet(
                            (prev) => ({
                              ...prev,
                              inventory: prev.inventory.map((it) =>
                                it.id === item.id
                                  ? { ...it, quantity: Math.max(0, it.quantity - 1) }
                                  : it,
                              ),
                            }),
                            `Decreased ${item.name} quantity`,
                            true,
                          )
                        }
                        className="text-zinc-400 hover:text-white p-0.5"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="font-mono-num text-xs font-bold text-amber-100 min-w-[1.5rem] text-center">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSheet(
                            (prev) => ({
                              ...prev,
                              inventory: prev.inventory.map((it) =>
                                it.id === item.id ? { ...it, quantity: it.quantity + 1 } : it,
                              ),
                            }),
                            `Increased ${item.name} quantity`,
                            true,
                          )
                        }
                        className="text-zinc-400 hover:text-white p-0.5"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSheet(
                          (prev) => ({
                            ...prev,
                            inventory: prev.inventory.filter((it) => it.id !== item.id),
                          }),
                          `Removed item ${item.name}`,
                          true,
                        )
                      }
                      className="p-1 text-zinc-500 hover:text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </OrnateCard>
    </div>
  );
}
