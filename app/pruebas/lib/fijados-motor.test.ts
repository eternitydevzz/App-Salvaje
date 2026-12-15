// F8 · la app encuentra y lanza el motor de fijados (antes, con el guion en el nombre, daba `motor_desconocido`).
// Sin render: con 101 frases el motor de verdad corta antes de dibujar, así que basta Python y es rápido.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { prepararApp } from "../ayuda";
import { ejecutarMotor, ErrorMotorApp, raizProyecto } from "@/lib/motores";
import { nuevoId } from "@/lib/ulid";
import { MOTOR_FIJADOS } from "@/app/api/fijados/fijados";

describe("motor de fijados desde la app", () => {
  it("el nombre sigue la convención de los motores y su script existe", () => {
    expect(MOTOR_FIJADOS).toBe("fijado_youtube");
    expect(fs.existsSync(path.join(raizProyecto(), "motores", MOTOR_FIJADOS, "ejecutar.py"))).toBe(true);
  });

  it("ejecutarMotor lo arranca (el error es el del motor, no motor_desconocido)", async () => {
    const { datos } = prepararApp();
    const frame = path.join(datos, "frame.jpg");
    fs.writeFileSync(frame, Buffer.from([0xff, 0xd8, 0xff, 0xe0]));
    const frases = Array.from({ length: 101 }, (_, i) => `Frase ${i + 1}`);
    const e = await ejecutarMotor({ motor: MOTOR_FIJADOS, trabajo_id: nuevoId(), marca_id: nuevoId(), entradas: { frame }, opciones: { frases, canal: "Hugo" } }).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ErrorMotorApp);
    expect((e as ErrorMotorApp).codigo).toBe("demasiadas_frases");
  });
});
