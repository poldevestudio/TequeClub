# TequeClub · Zona Norte 🧀🔥
### Tienda Web + Envío por Anillos en Mapa + Mercado Pago Checkout Pro (Vercel Serverless)

Sitio web comercial, portal mayorista (+5 docenas), calculador interactivo de envío por anillos desde Matheu y panel CRM de gestión para **TequeClub**.

---

## 🛵 Anillos de Envío Calibrados (desde Matheu, Ruta 25)

Origen por defecto en `lib/shipping.js` (sobreescribible en `.env` con `ORIGIN_LAT` y `ORIGIN_LNG`):
- **Anillo 0 (`0 – 2,5 km`):** **GRATIS (\$0)** desde 1 docena *(Matheu completo, Santa Isabel, 1° de Julio, Campo Chico)*.
- **Anillo 1 (`2,5 – 5,0 km`):** **\$1.500** — **GRATIS desde 2 docenas** *(Pilar del Este, Lagoon, Temaikèn, Zelaya, Highland Park, Septiembre)*.
- **Anillo 2 (`5,0 – 7,2 km`):** **\$2.000** — **GRATIS desde 3 docenas** *(Belén de Escobar completo, Maq. Savio, La Aldea, Manuel Alberti, entrada Maschwitz)*.
- **Anillo 3 (`7,2 – 11,5 km`):** **\$3.000** — **GRATIS desde 4 docenas** *(San Sebastián, Loma Verde, Maschwitz centro/Mall, Garín, Puertos, El Cazador, Palmas del Pilar, Del Viso, La Lonja)*.
- **Mayorista (mín. 5 docenas):** tarifa según anillo de 5 a 9 docenas, **GRATIS a partir de 10 docenas**.
- **Retiro en Matheu:** siempre **GRATIS**.

---

## 📦 Catálogo Inicial (`lib/catalog.js`)

- **Minorista (congelados):**
  - 1 docena Queso solo: **\$11.500** (`queso-12`)
  - 1 docena Jamón y Queso: **\$13.000** (`jyq-12`)
  - Combo Juntada (2 doc.): **\$23.000** (`combo-juntada-24`)
  - Combo Freezer (3 doc.): **\$33.000** (`combo-freezer-36`)
  - Combo Evento / Cumple (4 doc.): **\$42.000** (`combo-evento-48`)
- **Adicionales (potecitos 90 g):**
  - **Salsa Cheddar** (\$1.500), **Salsa de Morrón** (\$1.500), **Salsa de Apio** (\$1.500).
- **Mayorista (`mayorista.html` · mínimo 10 docenas · envío gratis en toda la zona):**
  - Caja Comercio / Bar & Cancha (10 doc.): **\$72.000** (\$7.200/doc.)
  - Caja Alto Volumen (20 doc.): **\$132.000** (\$6.600/doc.)
  - Caja Eventos / Distribuidor (30 doc.): **\$189.000** (\$6.300/doc.)

---

## 🧪 Cómo correr y probar en local

Requiere Node.js 20+ (sin `npm install`):

```powershell
# 1. Correr tests automatizados (catálogo, anillos, seguridad MP y panel admin)
npm test

# 2. Levantar servidor local en modo simulación de pago
$env:ALLOW_LOCAL_PAYMENT_SIMULATION="true"; npm run dev
```

Abrí `http://localhost:3000/`, elegí packs + salsas, ubicá una dirección en el mapa interactivo (o arrastrá el pin), tocá **«Pagar y confirmar pedido»** y probá el flujo completo en `gracias.html` y en `/admin.html` (clave dev local: `tequeclub-dev`).
