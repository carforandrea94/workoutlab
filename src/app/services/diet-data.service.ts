import { Injectable, signal } from '@angular/core';
import { DietPlan, Diet } from '../models/diet.model';
import { CicloDieta, ScelteOnOff, pianiOnOff } from '../core/utils/dieta-ciclo.util';
import { TipoGiorno } from '../core/utils/calendario.util';

@Injectable({ providedIn: 'root' })
export class DietDataService {

  diet: Diet = [];

  /** ON/OFF o ciclica, dal protocollo attivo. Un signal: la Dieta lo legge per dire il piano di oggi. */
  readonly ciclo = signal<CicloDieta>({ tipo: 'onoff', inizio: null });

  /** Nell'ON/OFF, i piani che l'utente ha scelto per i giorni di allenamento e di riposo (vedi pianiOnOff). */
  readonly scelte = signal<ScelteOnOff>({});

  applyDiet(diet: Diet, ciclo: CicloDieta = { tipo: 'onoff', inizio: null }, scelte: ScelteOnOff = {}): void {
    this.diet = diet;
    this.ciclo.set(ciclo);
    this.scelte.set(scelte);
  }

  getPlan(id: string) {
    return this.diet.find(p => p.id === id) ?? null;
  }

  /**
   * Il piano da seguire nei giorni di allenamento o di riposo. Solo nell'ON/OFF:
   * la ciclica va in fila col calendario e non sceglie in base all'allenamento.
   * Null se la dieta e' ciclica o se per quel tipo di giorno non c'e' un piano.
   */
  pianoPer(tipo: TipoGiorno): DietPlan | null {
    if (this.ciclo().tipo !== 'onoff') return null;
    const id = pianiOnOff(this.diet, this.scelte())[tipo];
    return id ? this.getPlan(id) : null;
  }
}
