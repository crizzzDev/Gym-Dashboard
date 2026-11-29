"""Horario semanal de ejemplo para los entrenadores de demostración.

Reglas del gimnasio (ajústalas aquí si cambian):
  - El gimnasio abre 12 h: turno de mañana 06:00-12:00 y turno de tarde 12:00-18:00, de lunes a sábado.
  - Siempre debe haber UNA persona en cada zona: pesas, crossfit y una clase
    (pilates, cardio, spinning, yoga... un solo entrenador que alterna sus clases).
  - Los "fijos" de cada zona rotan turnos entre sí; si falta alguien, cubre el de la otra zona.
  - Máximo 7 turnos de 6 h por semana (42 h) por entrenador.
"""
from typing import Dict, List, Tuple

WEEKDAYS = range(6)               # 0 = lunes ... 5 = sábado
BLOCKS = ("am", "pm")
POSTS = ("pesas", "crossfit", "clases")
MAX_BLOCKS_PER_WEEK = 7

# (nombre, correo, especialidades) · el usuario es Trainer + 3 dígitos de la cédula
DEMO_USERNAMES = ['Trainer214', 'Trainer387', 'Trainer520', 'Trainer646', 'Trainer733', 'Trainer158', 'Trainer902', 'Trainer471']
DEMO_TRAINERS: List[Tuple[str, str, List[str]]] = [
    ("Andrés Ruiz", "andres@gymanalytics.co", ["pesas"]),
    ("Valentina Mora", "valentina@gymanalytics.co", ["pesas"]),
    ("Sebastián Cruz", "sebastian@gymanalytics.co", ["crossfit"]),
    ("Camila Herrera", "camila@gymanalytics.co", ["pilates", "yoga"]),
    ("Julián Vargas", "julian@gymanalytics.co", ["cardio", "spinning"]),
    ("Daniela Ortiz", "daniela@gymanalytics.co", ["pesas"]),
    ("Mateo Rojas", "mateo@gymanalytics.co", ["crossfit"]),
    ("Laura Gómez", "laura@gymanalytics.co", ["funcional", "zumba"]),
]

# Quién cubre cada zona: primero los fijos, luego los de apoyo.
PRIORITY = {
    "crossfit": [[2, 6], [0, 1, 5]],
    "pesas": [[0, 1, 5], [2, 6]],
    "clases": [[3, 4, 7], []],
}


def build_roster() -> List[Dict]:
    """Devuelve [{trainer: índice en DEMO_TRAINERS, weekday, block, post=área}] sin choques ni excesos."""
    week = {i: 0 for i in range(len(DEMO_TRAINERS))}
    shifts: List[Dict] = []
    for day in WEEKDAYS:
        today = {i: 0 for i in week}
        for b, block in enumerate(BLOCKS):
            busy = set()
            for post in ("crossfit", "pesas", "clases"):
                chosen = None
                for group in PRIORITY[post]:
                    pool = [i for i in group if i not in busy and week[i] < MAX_BLOCKS_PER_WEEK]
                    if pool:
                        # menos carga semanal, luego menos carga hoy, y alterna mañana/tarde entre los fijos
                        chosen = min(pool, key=lambda i: (week[i], today[i], (i + day + b) % 2))
                        break
                if chosen is None:
                    continue  # zona sin cubrir (faltan entrenadores)
                busy.add(chosen)
                week[chosen] += 1
                today[chosen] += 1
                area = post
                if post == "clases":  # el entrenador alterna sus clases según el día y el turno
                    mine = DEMO_TRAINERS[chosen][2]
                    area = mine[(day + b) % len(mine)]
                shifts.append({"trainer": chosen, "weekday": day, "block": block, "post": area})
    return shifts


if __name__ == "__main__":
    import json
    roster = build_roster()
    need = len(WEEKDAYS) * len(BLOCKS) * len(POSTS)
    print(json.dumps(roster, separators=(",", ":")))
    print(f"cubiertos {len(roster)}/{need}")
    for i, (name, _, _) in enumerate(DEMO_TRAINERS):
        print(name, sum(1 for s in roster if s["trainer"] == i), "turnos")
