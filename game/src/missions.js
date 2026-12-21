// Missions, scoring, and the tower that remembers: every ring threaded,
// landing greased and storm read is written into the radio log as a deed,
// and the debrief reads your own history back to you.

import { CHAPTERS, ENDINGS, SORTIES, TOTAL_RINGS } from './config.js';

export function makeCampaign() {
  return {
    sortieIndex: 0,
    ringsTakenTotal: 0,
    perfectTotal: 0,
    score: 0,
    coins: 0,
    deeds: [],
    landings: [],
    startedAt: 0,
    finished: false,
    ending: null,
  };
}

export function rememberDeed(campaign, towerName, text) {
  campaign.deeds.push({ tower: towerName, text });
  if (campaign.deeds.length > 240) campaign.deeds.shift();
}

export function makeSortieState(sortie, rings) {
  return {
    sortie,
    rings,
    nextRing: 0,
    objectives: [
      { label: `Take off from ${sortie.from.name}`, done: true },
      { label: `Thread ${sortie.rings} rings (${sortie.kind.toLowerCase()})`, done: false },
      { label: `Carry: ${sortie.cargo}`, done: false },
      { label: `Land at ${sortie.to.name} (${sortie.to.code})`, done: false },
      { label: `Beat par ${Math.floor(sortie.parSeconds / 60)}:${String(sortie.parSeconds % 60).padStart(2, '0')}`, done: false },
    ],
    elapsed: 0,
    ringsTaken: 0,
    perfect: 0,
    radio: [],
  };
}

export function radioCall(state, campaign, speaker, text) {
  state.radio.push({ speaker, text });
  if (state.radio.length > 6) state.radio.shift();
  rememberDeed(campaign, speaker, text);
}

export function scoreRing(campaign, state, result, speedKt) {
  const points = result.perfect ? 250 : 120;
  const speedBonus = speedKt > 160 ? 60 : speedKt > 135 ? 30 : 0;
  campaign.score += points + speedBonus;
  campaign.ringsTakenTotal += 1;
  state.ringsTaken += 1;
  if (result.perfect) {
    campaign.perfectTotal += 1;
    state.perfect += 1;
  }
  return points + speedBonus;
}

export function completeSortie(campaign, state, grade, fuelL, damage) {
  const sortie = state.sortie;
  const timeBonus = Math.max(0, Math.round((sortie.parSeconds - state.elapsed) * 2));
  const fuelBonus = Math.round(fuelL * 1.5);
  const damagePenalty = Math.round(damage * 6);
  const total = sortie.reward + timeBonus + fuelBonus - damagePenalty;
  campaign.score += total;
  campaign.coins += sortie.reward;
  campaign.landings.push({ field: sortie.to.name, grade, sortie: sortie.name });
  state.objectives[1].done = state.ringsTaken >= sortie.rings;
  state.objectives[2].done = true;
  state.objectives[3].done = true;
  state.objectives[4].done = state.elapsed <= sortie.parSeconds;
  const next = campaign.sortieIndex + 1;
  if (next >= SORTIES.length) {
    campaign.finished = true;
    campaign.ending = pickEnding(campaign);
  } else {
    campaign.sortieIndex = next;
  }
  return { total, timeBonus, fuelBonus, damagePenalty, reward: sortie.reward, grade };
}

export function pickEnding(campaign) {
  const ringShare = campaign.ringsTakenTotal / TOTAL_RINGS;
  if (campaign.perfectTotal >= 60) return ENDINGS[3];
  if (ringShare > 0.92) return ENDINGS[4];
  if (campaign.deeds.length > 170) return ENDINGS[0];
  if (campaign.score > 26000) return ENDINGS[1];
  if (campaign.landings.length >= 24) return ENDINGS[2];
  return ENDINGS[5];
}

export function chapterOf(sortie) {
  return CHAPTERS[sortie.chapter];
}

export function campaignSummary(campaign) {
  return {
    sortiesDone: campaign.landings.length,
    rings: campaign.ringsTakenTotal,
    perfect: campaign.perfectTotal,
    deeds: campaign.deeds.length,
    score: campaign.score,
    coins: campaign.coins,
  };
}
