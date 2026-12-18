import * as XLSX from "xlsx";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import AlumnosModulo from "./components/AlumnosModulo.jsx";
import ConsultaAlumnoPublica from "./components/ConsultaAlumnoPublica";
import ConfiguracionModulo from "./components/ConfiguracionModulo";
import PadresModulo from "./components/PadresModulo";
import ProductosMasVendidosModulo from "./components/ProductosMasVendidosModulo";
import KardexModulo from "./components/KardexModulo";
import ProductosFormaPagoModulo from "./components/ProductosFormaPagoModulo";
import PortalUsuarioModulo from "./components/PortalUsuarioModulo";

const API_URL =
  typeof window !== "undefined" &&
  ["localhost", "127.0.0.1"].includes(window.location.hostname)
    ? "http://localhost:3000"
    : "https://pos-nube-backend.onrender.com";


const ROLES_POS = {
  SUPER_ADMIN: "SUPER_ADMIN",
  ADMIN: "ADMIN",
  ENCARGADO_LOCAL: "ENCARGADO_LOCAL",
  CAJERO: "CAJERO",
  AUDITOR: "AUDITOR",
  PADRE: "PADRE",
  ESTUDIANTE: "ESTUDIANTE",
};

const MENU_POR_ROL = {
  SUPER_ADMIN: ["*"],
  ADMIN: ["*"],
  ENCARGADO_LOCAL: [
    /* dashboard y módulo Ventas ocultos */,
    "nueva_orden",
    "alumnos",
    "profesores",
    "menu_cafeteria",
    "stock",
    "recargas",
    "egresos",
    "cierre_caja",
  ],
  CAJERO: [
    "nueva_orden",
    "alumnos",
    "profesores",
    "stock",
    "egresos",
    "cierre_caja",
  ],
  PADRE: [],
  ESTUDIANTE: [],
  AUDITOR: [
    "consultar_ventas",
    "stock",
    "recargas",
    "egresos",
    "cierre_caja",
    "productos_vendidos",
    "productos_dia",
    "productos_mas_vendidos",
    "kardex_productos",
    "productos_forma_pago",
  ],
};

const VISTA_INICIAL_POR_ROL = {
  SUPER_ADMIN: { vista: "dashboard" },
  ADMIN: { vista: "dashboard" },
  ENCARGADO_LOCAL: { vista: "ventas", ventas: "registrar" },
  CAJERO: { vista: "ventas", ventas: "registrar" },
  AUDITOR: { vista: "reporte_cierre" },
  PADRE: { vista: "portal" },
  ESTUDIANTE: { vista: "portal" },
};

const PERMISOS_FRONTEND = {
  SUPER_ADMIN: ["*"],
  ADMIN: ["*"],
  ENCARGADO_LOCAL: [
    "ventas.ver",
    "ventas.crear",
    "productos.ver",
    "inventario.ver",
    "inventario.gestionar",
    "personas.ver",
    "recargas.ver",
    "recargas.gestionar",
    "egresos.ver",
    "egresos.gestionar",
    "cierres.ver",
    "cierres.crear",
  ],
  CAJERO: [
    "ventas.ver",
    "ventas.crear",
    "productos.ver",
    "inventario.ver",
    "inventario.gestionar",
    "personas.ver",
    "egresos.ver",
    "egresos.gestionar",
    "cierres.ver",
    "cierres.crear",
  ],
  PADRE: [],
  ESTUDIANTE: [],
  AUDITOR: [
    "ventas.ver",
    "productos.ver",
    "inventario.ver",
    "recargas.ver",
    "egresos.ver",
    "cierres.ver",
    "reportes.ver",
  ],
};

const normalizarRol = (rol) => String(rol || "").trim().toUpperCase();

const detectarPantallaCompacta = () => {
  if (typeof window === "undefined") return false;
  const anchoVentana = Number(window.innerWidth || 0);
  const anchoPantalla = Number(window.screen?.width || 0);
  return (
    (anchoVentana > 0 && anchoVentana <= 820) ||
    (anchoPantalla > 0 && anchoPantalla <= 820)
  );
};

const puedeRol = (rol, permiso) => {
  const lista = PERMISOS_FRONTEND[normalizarRol(rol)] || [];
  return lista.includes("*") || lista.includes(permiso);
};


const INSTITUCIONES = [
  { id: 1, nombre: "Colegio Marista" },
  { id: 2, nombre: "Colegio Pensionado Universitario" },
  { id: 3, nombre: "FEUE" },
  { id: 4, nombre: "Club Los Cipreses" },
];

const obtenerLocalEgresoPorInstitucion = (institucionId) => {
  const id = Number(institucionId || 0);

  if (id === 1) return "MARISTA";
  if (id === 2) return "PENSIONADO";
  if (id === 3) return "FEUE";
  if (id === 4) return "CIPRES";

  const institucion = INSTITUCIONES.find(
    (item) => Number(item.id) === id
  );

  return String(institucion?.nombre || "INSTITUCION")
    .trim()
    .toUpperCase();
};

const normalizarInstitucionId = (valor) => {
  if (valor === null || valor === undefined || valor === "") return null;
  const numero = Number(valor);
  return Number.isInteger(numero) && numero > 0 ? numero : null;
};

// Solo para operaciones monetarias: mensajes legibles si Render devuelve HTML
// en vez de JSON. Nunca supone éxito cuando la respuesta es ambigua.
const leerRespuestaOperacionMonetaria = async (respuesta, nombreOperacion) => {
  const tipo = String(respuesta.headers.get("content-type") || "").toLowerCase();
  if (!tipo.includes("application/json") && !tipo.includes("+json")) {
    throw new Error(
      `${nombreOperacion}: el servidor respondió HTTP ${respuesta.status} sin JSON. ` +
      "No repitas la operación hasta verificar en el historial si ya se registró."
    );
  }
  let datos;
  try {
    datos = await respuesta.json();
  } catch (_error) {
    throw new Error(
      `${nombreOperacion}: respuesta incompleta del servidor (HTTP ${respuesta.status}). ` +
      "Comprueba el historial antes de volver a intentar."
    );
  }
  return datos;
};

const formatearMoneda = (valor) => {
  return `$${Number(valor || 0).toFixed(2)}`;
};

const formatearFechaInput = (valor) => {
  if (!valor) return "";
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return "";
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, "0");
  const dia = String(fecha.getDate()).padStart(2, "0");
  return `${anio}-${mes}-${dia}`;
};

const formatearFechaHora = (valor) => {
  if (!valor) return "-";
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return "-";
  return fecha.toLocaleString();
};

const obtenerFechaEcuadorISO = () => {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Guayaquil",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const tomar = (tipo) =>
    partes.find((parte) => parte.type === tipo)?.value || "";

  return `${tomar("year")}-${tomar("month")}-${tomar("day")}`;
};

const normalizarFechaISO = (valor) => {
  if (!valor) return "";

  const texto = String(valor).trim();
  const coincidencia = texto.match(/^(\d{4})-(\d{2})-(\d{2})/);

  if (coincidencia) {
    return `${coincidencia[1]}-${coincidencia[2]}-${coincidencia[3]}`;
  }

  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return "";

  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Guayaquil",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(fecha);

  const tomar = (tipo) =>
    partes.find((parte) => parte.type === tipo)?.value || "";

  return `${tomar("year")}-${tomar("month")}-${tomar("day")}`;
};

const formatearSoloFecha = (valor) => {
  const fechaISO = normalizarFechaISO(valor);
  if (!fechaISO) return "-";

  const [anio, mes, dia] = fechaISO.split("-");
  return `${dia}/${mes}/${anio}`;
};

const formatearSoloHora = (valor) => {
  if (!valor) return "-";
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return "-";
  return fecha.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
};

const codigoUbicacionCierre = (nombre) => {
  const texto = String(nombre || "HIST")
    .trim()
    .toUpperCase();

  if (texto.includes("BAR")) return "BAR";
  if (texto.includes("KIOS")) return "KIOSKO";

  return (
    texto
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^A-Z0-9]+/g, "")
      .slice(0, 8) || "HIST"
  );
};

const obtenerCodigoCierre = (cierre) => {
  if (cierre?.codigo_cierre) return String(cierre.codigo_cierre);

  const fecha = normalizarFechaISO(
    cierre?.fecha ||
      cierre?.periodo_hasta ||
      cierre?.created_at
  ).replace(/-/g, "");

  const ubicacion = codigoUbicacionCierre(cierre?.punto_nombre);
  const jornada = String(cierre?.jornada_id || cierre?.id || 0).padStart(3, "0");

  return `CIE-${fecha || "00000000"}-${ubicacion}-${jornada}`;
};

const subtotalRecargasCierre = (cierre) =>
  Number(cierre?.subtotal_recargas ??
    (Number(cierre?.recargas_efectivo || 0) +
      Number(cierre?.recargas_transferencia || 0)));

const subtotalVentasCierre = (cierre) =>
  Number(cierre?.subtotal_ventas ??
    (Number(cierre?.ventas_efectivo || 0) +
      Number(cierre?.ventas_transferencia || 0) +
      Number(cierre?.ventas_tarjeta || 0) +
      Number(cierre?.ventas_saldo || 0) +
      Number(cierre?.ventas_credito || 0)));

const subtotalEgresosCierre = (cierre) =>
  Number(cierre?.subtotal_egresos ?? cierre?.egresos_total ?? 0);

const efectivoEsperadoCierre = (cierre) =>
  Number(cierre?.efectivo_esperado ??
    (Number(cierre?.ventas_efectivo || 0) +
      Number(cierre?.recargas_efectivo || 0) -
      Number(cierre?.egresos_total || 0)));

const granTotalCierre = (cierre) =>
  Number(cierre?.gran_total ??
    (subtotalRecargasCierre(cierre) + subtotalVentasCierre(cierre)));

// Normaliza nombres equivalentes de ubicación para que una existencia histórica
// guardada como KIOSCO siga perteneciendo al punto actual KIOSKO.
// Normalizador general disponible para todo App.jsx.
// Debe estar fuera del importador de Stock porque también se usa en Ventas.
const normalizarTexto = (valor) =>
  String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toUpperCase();

const normalizarUbicacionFrontend = (valor, institucionId = null) => {
  const texto = String(valor || "PRINCIPAL")
    .trim()
    .toUpperCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");

  if (["KIOSCO", "KIOSKO"].includes(texto)) return "KIOSKO";

  // MARISTA: ADMINISTRACIÓN + BAR. No existe BAR PRINCIPAL como punto
  // de inventario/venta y cualquier alias histórico se representa como BAR.
  if (
    Number(institucionId || 0) === 1 &&
    ["PRINCIPAL", "BAR", "BAR PRINCIPAL"].includes(texto)
  ) {
    return "BAR";
  }

  // PENSIONADO (institución 2): SOLO BAR PRINCIPAL + KIOSKO.
  // PRINCIPAL y BAR son aliases históricos que deben caer en BAR PRINCIPAL.
  if (
    Number(institucionId || 0) === 2 &&
    ["PRINCIPAL", "BAR", "BAR PRINCIPAL"].includes(texto)
  ) {
    return "BAR PRINCIPAL";
  }

  // FEUE (institución 3): existe un solo punto operativo = BAR.
  // PRINCIPAL / BAR PRINCIPAL / KIOSKO son aliases históricos del mismo BAR.
  if (
    Number(institucionId || 0) === 3 &&
    ["PRINCIPAL", "BAR", "BAR PRINCIPAL", "KIOSKO"].includes(texto)
  ) {
    return "BAR";
  }

  // En otras instituciones conservamos los nombres reales.
  if (texto === "BAR") return "BAR";
  if (texto === "BAR PRINCIPAL") return "BAR PRINCIPAL";
  if (!texto || texto === "PRINCIPAL") return "PRINCIPAL";

  return texto;
};

const crearMiniaturaGaleria = (nombre, emoji, fondo = "#eef2ff") => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600"><rect width="600" height="600" rx="48" fill="${fondo}"/><circle cx="300" cy="255" r="155" fill="#ffffff" opacity="0.94"/><text x="300" y="320" text-anchor="middle" font-size="190" font-family="Arial, sans-serif">${emoji}</text><rect x="55" y="455" width="490" height="82" rx="26" fill="#ffffff" opacity="0.96"/><text x="300" y="507" text-anchor="middle" font-size="29" font-weight="700" font-family="Arial, sans-serif" fill="#172554">${nombre}</text></svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
};

const GALERIA_PRODUCTOS_BASE = [
  ["Hamburguesa","🍔","Comida rápida","#fff7ed"],
  ["Hamburguesa con queso","🍔","Comida rápida","#fff7ed"],
  ["Hamburguesa de pollo","🍔","Comida rápida","#fff7ed"],
  ["Hot dog","🌭","Comida rápida","#fff7ed"],
  ["Choripán","🌭","Comida rápida","#fff7ed"],
  ["Salchipapa","🍟","Comida rápida","#fff7ed"],
  ["Papi pollo","🍗","Comida rápida","#fff7ed"],
  ["Pizza","🍕","Comida rápida","#fff7ed"],
  ["Pizza de jamón","🍕","Comida rápida","#fff7ed"],
  ["Pizza de pollo","🍕","Comida rápida","#fff7ed"],
  ["Alitas BBQ","🍗","Comida rápida","#fff7ed"],
  ["Nuggets de pollo","🍗","Comida rápida","#fff7ed"],
  ["Papas fritas","🍟","Comida rápida","#fff7ed"],
  ["Papas con queso","🍟","Comida rápida","#fff7ed"],
  ["Burrito","🌯","Comida rápida","#fff7ed"],
  ["Taco","🌮","Comida rápida","#fff7ed"],
  ["Pincho de pollo","🍢","Comida rápida","#fff7ed"],
  ["Pincho mixto","🍢","Comida rápida","#fff7ed"],
  ["Bolón de queso","🟢","Tradicional","#fef9c3"],
  ["Bolón de chicharrón","🟢","Tradicional","#fef9c3"],
  ["Bolón mixto","🟢","Tradicional","#fef9c3"],
  ["Tigrillo","🍳","Tradicional","#fef9c3"],
  ["Humita","🌽","Tradicional","#fef9c3"],
  ["Tamal de pollo","🫔","Tradicional","#fef9c3"],
  ["Quimbolito","🧁","Tradicional","#fef9c3"],
  ["Corviche","🌽","Tradicional","#fef9c3"],
  ["Muchín de yuca","🥔","Tradicional","#fef9c3"],
  ["Empanada de verde","🥟","Tradicional","#fef9c3"],
  ["Empanada de viento","🥟","Tradicional","#fef9c3"],
  ["Empanada de morocho","🥟","Tradicional","#fef9c3"],
  ["Empanada de queso","🥟","Tradicional","#fef9c3"],
  ["Empanada de pollo","🥟","Tradicional","#fef9c3"],
  ["Empanada de carne","🥟","Tradicional","#fef9c3"],
  ["Maduro con queso","🍌","Tradicional","#fef9c3"],
  ["Patacones con queso","🍌","Tradicional","#fef9c3"],
  ["Choclo con queso","🌽","Tradicional","#fef9c3"],
  ["Mote con chicharrón","🍲","Tradicional","#fef9c3"],
  ["Chochos con tostado","🥣","Tradicional","#fef9c3"],
  ["Cevichochos","🥣","Tradicional","#fef9c3"],
  ["Morocho","🥛","Tradicional","#fef9c3"],
  ["Papa rellena","🥔","Tradicional","#fef9c3"],
  ["Sánduche de jamón y queso","🥪","Sánduches","#f0fdf4"],
  ["Sánduche de queso","🥪","Sánduches","#f0fdf4"],
  ["Sánduche de pollo","🥪","Sánduches","#f0fdf4"],
  ["Sánduche de atún","🥪","Sánduches","#f0fdf4"],
  ["Sánduche mixto","🥪","Sánduches","#f0fdf4"],
  ["Sánduche integral","🥪","Sánduches","#f0fdf4"],
  ["Tostada de queso","🍞","Sánduches","#f0fdf4"],
  ["Tostada mixta","🍞","Sánduches","#f0fdf4"],
  ["Tostada de pollo","🍞","Sánduches","#f0fdf4"],
  ["Pan de yuca","🥖","Panadería","#fff7ed"],
  ["Croissant","🥐","Panadería","#fff7ed"],
  ["Pan de queso","🥖","Panadería","#fff7ed"],
  ["Pan de chocolate","🥐","Panadería","#fff7ed"],
  ["Pastel de pollo","🥧","Panadería","#fff7ed"],
  ["Pastel de carne","🥧","Panadería","#fff7ed"],
  ["Donut","🍩","Panadería","#fff7ed"],
  ["Muffin","🧁","Panadería","#fff7ed"],
  ["Galleta de avena","🍪","Panadería","#fff7ed"],
  ["Galleta de chocolate","🍪","Panadería","#fff7ed"],
  ["Bizcocho","🥖","Panadería","#fff7ed"],
  ["Torta de chocolate","🍰","Postres","#fdf2f8"],
  ["Torta de zanahoria","🍰","Postres","#fdf2f8"],
  ["Torta de naranja","🍰","Postres","#fdf2f8"],
  ["Torta de banano","🍰","Postres","#fdf2f8"],
  ["Cupcake","🧁","Postres","#fdf2f8"],
  ["Gelatina","🍮","Postres","#fdf2f8"],
  ["Flan","🍮","Postres","#fdf2f8"],
  ["Helado","🍦","Postres","#fdf2f8"],
  ["Paleta de fruta","🍧","Postres","#fdf2f8"],
  ["Pie de manzana","🥧","Postres","#fdf2f8"],
  ["Brownie","🍫","Postres","#fdf2f8"],
  ["Fresas con crema","🍓","Postres","#fdf2f8"],
  ["Manzana","🍎","Frutas","#f0fdf4"],
  ["Banano","🍌","Frutas","#f0fdf4"],
  ["Sandía","🍉","Frutas","#f0fdf4"],
  ["Piña","🍍","Frutas","#f0fdf4"],
  ["Uvas","🍇","Frutas","#f0fdf4"],
  ["Fresas","🍓","Frutas","#f0fdf4"],
  ["Naranja","🍊","Frutas","#f0fdf4"],
  ["Mango","🥭","Frutas","#f0fdf4"],
  ["Ensalada de frutas","🍓","Frutas","#f0fdf4"],
  ["Brocheta de frutas","🍢","Frutas","#f0fdf4"],
  ["Fruta con yogur y granola","🥣","Frutas","#f0fdf4"],
  ["Agua","💧","Bebidas","#eff6ff"],
  ["Agua mineral","💧","Bebidas","#eff6ff"],
  ["Jugo de naranja","🧃","Bebidas","#eff6ff"],
  ["Jugo de mora","🧃","Bebidas","#eff6ff"],
  ["Jugo de maracuyá","🧃","Bebidas","#eff6ff"],
  ["Jugo de tomate de árbol","🧃","Bebidas","#eff6ff"],
  ["Limonada","🍋","Bebidas","#eff6ff"],
  ["Batido de fruta","🥤","Bebidas","#eff6ff"],
  ["Yogur","🥛","Bebidas","#eff6ff"],
  ["Leche chocolatada","🥛","Bebidas","#eff6ff"],
  ["Avena","🥛","Bebidas","#eff6ff"],
  ["Café","☕","Bebidas","#eff6ff"],
  ["Chocolate caliente","☕","Bebidas","#eff6ff"],
  ["Aromática","🍵","Bebidas","#eff6ff"],
  ["Té frío","🥤","Bebidas","#eff6ff"],
  ["Arroz con pollo","🍛","Platos","#f8fafc"],
  ["Arroz con menestra y carne","🍛","Platos","#f8fafc"],
  ["Seco de pollo","🍗","Platos","#f8fafc"],
  ["Seco de carne","🥩","Platos","#f8fafc"],
  ["Lasaña","🍝","Platos","#f8fafc"],
  ["Espagueti","🍝","Platos","#f8fafc"],
  ["Encebollado","🍲","Platos","#f8fafc"],
  ["Sopa del día","🍲","Platos","#f8fafc"],
  ["Ensalada","🥗","Platos","#f8fafc"],
  ["Menú del día","🍽️","Platos","#f8fafc"],
  ["Canguil","🍿","Snacks","#fefce8"],
  ["Chifles","🍌","Snacks","#fefce8"],
  ["Tostado","🌽","Snacks","#fefce8"],
  ["Granola","🥣","Snacks","#fefce8"]
].map(([nombre,emoji,categoria,fondo],indice)=>({
  id:`base-${indice+1}`,nombre,categoria,imagen:crearMiniaturaGaleria(nombre,emoji,fondo),base:true
}));

export default function App() {
  const [correo, setCorreo] = useState("");
const [password, setPassword] = useState("");
const [mensaje, setMensaje] = useState("");
const [cargando, setCargando] = useState(false);
const [loginInstitucionId, setLoginInstitucionId] = useState("");
const [loginPuntosOperacion, setLoginPuntosOperacion] = useState([]);
const [loginPuntoId, setLoginPuntoId] = useState("ADMIN");
const [cargandoLoginPuntos, setCargandoLoginPuntos] = useState(false);
const [mostrarRegistroPadrePortal, setMostrarRegistroPadrePortal] = useState(false);
const [registroPadrePortal, setRegistroPadrePortal] = useState({
  cedula: "",
  nombres: "",
  apellidos: "",
  correo: "",
  password: "",
  confirmar_password: "",
});
const [mensajeRegistroPadre, setMensajeRegistroPadre] = useState("");
const [cargandoRegistroPadre, setCargandoRegistroPadre] = useState(false);
const [mostrarRecuperarAccesoPadre, setMostrarRecuperarAccesoPadre] = useState(false);
const [recuperarAccesoPadre, setRecuperarAccesoPadre] = useState({
  cedula: "",
  correo_verificacion: "",
  nuevo_correo: "",
  nueva_password: "",
  confirmar_password: "",
});
const [mensajeRecuperarAccesoPadre, setMensajeRecuperarAccesoPadre] = useState("");
const [cargandoRecuperarAccesoPadre, setCargandoRecuperarAccesoPadre] = useState(false);
const [eventoInstalacionPadres, setEventoInstalacionPadres] = useState(null);
const [appPadresInstalada, setAppPadresInstalada] = useState(() => {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)")?.matches ||
    window.navigator?.standalone === true
  );
});
const [mensajeInstalacionPadres, setMensajeInstalacionPadres] = useState("");
const clicksAccesoAdminPadresRef = useRef({ cantidad: 0, ultimoClick: 0 });
const [esPantallaCompacta, setEsPantallaCompacta] = useState(() =>
  detectarPantallaCompacta()
);
const [menuQ2Abierto, setMenuQ2Abierto] = useState(false);

useEffect(() => {
  let viewport = document.querySelector('meta[name="viewport"]');
  if (!viewport) {
    viewport = document.createElement("meta");
    viewport.setAttribute("name", "viewport");
    document.head.appendChild(viewport);
  }
  viewport.setAttribute(
    "content",
    "width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover"
  );

  const actualizarPantalla = () => {
    const compacta = detectarPantallaCompacta();
    setEsPantallaCompacta(compacta);
    if (!compacta) setMenuQ2Abierto(false);
  };

  actualizarPantalla();
  window.addEventListener("resize", actualizarPantalla);
  window.addEventListener("orientationchange", actualizarPantalla);
  return () => {
    window.removeEventListener("resize", actualizarPantalla);
    window.removeEventListener("orientationchange", actualizarPantalla);
  };
}, []);



/*
 * BARRA HORIZONTAL SUPERIOR GLOBAL PARA TABLAS ANCHAS
 * ----------------------------------------------------
 * Se aplica automáticamente a cualquier tabla del sistema que necesite
 * desplazamiento horizontal, incluso dentro de módulos/componentes importados.
 *
 * - Conserva la barra horizontal inferior existente.
 * - Agrega una barra superior sincronizada.
 * - La barra superior queda visible/sticky mientras se navega por la tabla.
 * - No cambia datos, filtros, ventas, cierres ni lógica de negocio.
 */
useEffect(() => {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return undefined;
  }

  const registros = new Map();
  let rafId = 0;

  const esTablaAjustadaSinScroll = (tabla) => {
    const estilo = window.getComputedStyle(tabla);
    return (
      String(estilo.tableLayout || "").toLowerCase() === "fixed" &&
      tabla.scrollWidth <= tabla.clientWidth + 4
    );
  };

  const encontrarContenedorHorizontal = (tabla) => {
    let nodo = tabla.parentElement;
    let profundidad = 0;

    while (nodo && nodo !== document.body && profundidad < 6) {
      const estilo = window.getComputedStyle(nodo);
      const overflowX = String(estilo.overflowX || "").toLowerCase();
      const desborda =
        Math.max(nodo.scrollWidth, tabla.scrollWidth) > nodo.clientWidth + 4;

      if (
        desborda &&
        (overflowX === "auto" || overflowX === "scroll")
      ) {
        return nodo;
      }

      nodo = nodo.parentElement;
      profundidad += 1;
    }

    const padre = tabla.parentElement;

    if (
      padre &&
      !esTablaAjustadaSinScroll(tabla) &&
      tabla.scrollWidth > padre.clientWidth + 4
    ) {
      // Algunas tablas antiguas no tenían wrapper horizontal explícito.
      // Solo habilitamos el scroll en su contenedor inmediato.
      padre.style.overflowX = "auto";
      padre.style.maxWidth = padre.style.maxWidth || "100%";
      padre.style.WebkitOverflowScrolling = "touch";
      return padre;
    }

    return null;
  };

  const actualizarBarra = (contenedor, registro) => {
    if (!contenedor?.isConnected || !registro?.barra?.isConnected) return;

    const anchoReal = Math.max(
      Number(contenedor.scrollWidth || 0),
      Number(contenedor.clientWidth || 0)
    );
    const necesitaScroll = anchoReal > Number(contenedor.clientWidth || 0) + 4;

    registro.interior.style.width = `${Math.max(anchoReal, 1)}px`;
    registro.barra.style.display = necesitaScroll ? "block" : "none";
    registro.barra.style.top =
      window.innerWidth <= 820 ? "58px" : "68px";

    if (necesitaScroll) {
      registro.barra.scrollLeft = contenedor.scrollLeft;
    }
  };

  const crearBarra = (contenedor) => {
    if (!contenedor || registros.has(contenedor)) return;

    const barra = document.createElement("div");
    const interior = document.createElement("div");

    barra.setAttribute("data-pos-scroll-horizontal-superior", "true");
    barra.setAttribute("role", "region");
    barra.setAttribute(
      "aria-label",
      "Desplazamiento horizontal superior de la tabla"
    );

    barra.style.width = "100%";
    barra.style.maxWidth = "100%";
    barra.style.height = "18px";
    barra.style.overflowX = "auto";
    barra.style.overflowY = "hidden";
    barra.style.margin = "0 0 6px 0";
    barra.style.position = "sticky";
    barra.style.zIndex = "35";
    barra.style.background = "#ffffff";
    barra.style.borderBottom = "1px solid #e5e7eb";
    barra.style.boxSizing = "border-box";
    barra.style.scrollbarGutter = "stable";
    barra.style.WebkitOverflowScrolling = "touch";

    interior.style.height = "1px";
    interior.style.minHeight = "1px";
    interior.style.pointerEvents = "none";

    barra.appendChild(interior);

    const padre = contenedor.parentElement;
    if (!padre) return;

    padre.insertBefore(barra, contenedor);

    let sincronizando = false;

    const desdeBarra = () => {
      if (sincronizando) return;
      sincronizando = true;
      contenedor.scrollLeft = barra.scrollLeft;
      window.requestAnimationFrame(() => {
        sincronizando = false;
      });
    };

    const desdeTabla = () => {
      if (sincronizando) return;
      sincronizando = true;
      barra.scrollLeft = contenedor.scrollLeft;
      window.requestAnimationFrame(() => {
        sincronizando = false;
      });
    };

    barra.addEventListener("scroll", desdeBarra, { passive: true });
    contenedor.addEventListener("scroll", desdeTabla, { passive: true });

    const registro = {
      barra,
      interior,
      desdeBarra,
      desdeTabla,
    };

    registros.set(contenedor, registro);
    actualizarBarra(contenedor, registro);
  };

  const limpiarDesconectados = () => {
    for (const [contenedor, registro] of registros.entries()) {
      if (!contenedor.isConnected || !registro.barra.isConnected) {
        registro.barra.removeEventListener("scroll", registro.desdeBarra);
        contenedor.removeEventListener("scroll", registro.desdeTabla);

        if (registro.barra.isConnected) {
          registro.barra.remove();
        }

        registros.delete(contenedor);
      }
    }
  };

  const revisarTablas = () => {
    rafId = 0;
    limpiarDesconectados();

    const tablas = Array.from(document.querySelectorAll("table"));

    tablas.forEach((tabla) => {
      const contenedor = encontrarContenedorHorizontal(tabla);
      if (!contenedor) return;

      crearBarra(contenedor);

      const registro = registros.get(contenedor);
      if (registro) {
        actualizarBarra(contenedor, registro);
      }
    });
  };

  const programarRevision = () => {
    if (rafId) window.cancelAnimationFrame(rafId);
    rafId = window.requestAnimationFrame(revisarTablas);
  };

  const observadorMutaciones = new MutationObserver(programarRevision);
  observadorMutaciones.observe(document.body, {
    childList: true,
    subtree: true,
  });

  const alRedimensionar = () => {
    for (const [contenedor, registro] of registros.entries()) {
      actualizarBarra(contenedor, registro);
    }
    programarRevision();
  };

  window.addEventListener("resize", alRedimensionar);
  window.addEventListener("orientationchange", alRedimensionar);

  programarRevision();

  return () => {
    if (rafId) window.cancelAnimationFrame(rafId);

    observadorMutaciones.disconnect();
    window.removeEventListener("resize", alRedimensionar);
    window.removeEventListener("orientationchange", alRedimensionar);

    for (const [contenedor, registro] of registros.entries()) {
      registro.barra.removeEventListener("scroll", registro.desdeBarra);
      contenedor.removeEventListener("scroll", registro.desdeTabla);

      if (registro.barra.isConnected) {
        registro.barra.remove();
      }
    }

    registros.clear();
  };
}, []);


// PWA POS NUBE / PORTAL DE PADRES
useEffect(() => {
  if (typeof document === "undefined" || typeof window === "undefined") return;

  const paramsPwa = new URLSearchParams(window.location.search);
  const esPortalPadresPwa = paramsPwa.get("portal") === "padres";

  let manifestLink = document.querySelector('link[rel="manifest"]');
  if (!manifestLink) {
    manifestLink = document.createElement("link");
    manifestLink.setAttribute("rel", "manifest");
    document.head.appendChild(manifestLink);
  }

  manifestLink.setAttribute(
    "href",
    esPortalPadresPwa
      ? "/manifest-padres.webmanifest?v=1"
      : "/manifest.webmanifest?v=1"
  );

  document.title = esPortalPadresPwa ? "POS NUBE Padres" : "POS NUBE";

  const asegurarMeta = (selector, atributos) => {
    let meta = document.querySelector(selector);
    if (!meta) {
      meta = document.createElement("meta");
      document.head.appendChild(meta);
    }
    Object.entries(atributos).forEach(([clave, valor]) => {
      meta.setAttribute(clave, valor);
    });
  };

  const asegurarLink = (selector, atributos) => {
    let link = document.querySelector(selector);
    if (!link) {
      link = document.createElement("link");
      document.head.appendChild(link);
    }
    Object.entries(atributos).forEach(([clave, valor]) => {
      link.setAttribute(clave, valor);
    });
  };

  asegurarMeta('meta[name="theme-color"]', { name: "theme-color", content: "#1d4ed8" });
  asegurarMeta('meta[name="mobile-web-app-capable"]', { name: "mobile-web-app-capable", content: "yes" });
  asegurarMeta('meta[name="apple-mobile-web-app-capable"]', { name: "apple-mobile-web-app-capable", content: "yes" });
  asegurarMeta('meta[name="apple-mobile-web-app-status-bar-style"]', { name: "apple-mobile-web-app-status-bar-style", content: "default" });
  asegurarMeta('meta[name="apple-mobile-web-app-title"]', {
    name: "apple-mobile-web-app-title",
    content: esPortalPadresPwa ? "POS NUBE Padres" : "POS NUBE",
  });
  asegurarLink('link[rel="apple-touch-icon"]', { rel: "apple-touch-icon", href: "/pwa-icon-192.png" });

  if ("serviceWorker" in navigator) {
    const registrar = async () => {
      try {
        if ("caches" in window) {
          const claves = await caches.keys();
          await Promise.all(
            claves
              .filter((clave) => String(clave).startsWith("pos-nube-pwa-"))
              .map((clave) => caches.delete(clave))
          );
        }
        const registro = await navigator.serviceWorker.register("/sw.js?v=10", { scope: "/" });
        if (registro?.update) registro.update().catch(() => {});
        console.log("POS NUBE PWA activa:", registro.scope);
      } catch (error) {
        console.error("No se pudo registrar la PWA:", error);
      }
    };
    if (document.readyState === "complete") registrar();
    else window.addEventListener("load", registrar, { once: true });
  }
}, []);

useEffect(() => {
  if (typeof window === "undefined") return undefined;

  const capturarInstalacion = (event) => {
    event.preventDefault();
    setEventoInstalacionPadres(event);
    setMensajeInstalacionPadres("");
  };
  const confirmarInstalacion = () => {
    setAppPadresInstalada(true);
    setEventoInstalacionPadres(null);
    setMensajeInstalacionPadres("App de Padres instalada correctamente.");
  };

  window.addEventListener("beforeinstallprompt", capturarInstalacion);
  window.addEventListener("appinstalled", confirmarInstalacion);
  return () => {
    window.removeEventListener("beforeinstallprompt", capturarInstalacion);
    window.removeEventListener("appinstalled", confirmarInstalacion);
  };
}, []);

const instalarAppPadres = async () => {
  if (appPadresInstalada) {
    setMensajeInstalacionPadres("La App de Padres ya está instalada.");
    return;
  }

  if (eventoInstalacionPadres) {
    try {
      await eventoInstalacionPadres.prompt();
      const eleccion = await eventoInstalacionPadres.userChoice;
      setMensajeInstalacionPadres(
        eleccion?.outcome === "accepted"
          ? "Instalando POS NUBE Padres..."
          : "Instalación cancelada."
      );
      setEventoInstalacionPadres(null);
      return;
    } catch (error) {
      console.error("No se pudo mostrar la instalación PWA:", error);
    }
  }

  const esIOS =
    /iphone|ipad|ipod/i.test(window.navigator.userAgent || "") &&
    !window.MSStream;

  setMensajeInstalacionPadres(
    esIOS
      ? "En iPhone/iPad: toca Compartir y luego “Añadir a pantalla de inicio”."
      : "En el menú del navegador selecciona “Instalar app” o “Añadir a pantalla de inicio”."
  );
};

const registrarClickAccesoAdminPadres = () => {
  const ahora = Date.now();
  const anterior = clicksAccesoAdminPadresRef.current;

  // Si pasan más de 2 segundos, reinicia la secuencia.
  if (ahora - Number(anterior.ultimoClick || 0) > 2000) {
    anterior.cantidad = 0;
  }

  anterior.cantidad += 1;
  anterior.ultimoClick = ahora;

  if (anterior.cantidad >= 3) {
    anterior.cantidad = 0;
    // Sale del portal de padres y vuelve al login administrativo/operativo normal.
    window.location.href = window.location.pathname;
  }
};


const [verPasswordLogin, setVerPasswordLogin] = useState(false);
const [verPasswordActual, setVerPasswordActual] = useState(false);
const [verPasswordNueva, setVerPasswordNueva] = useState(false);
const [verPasswordConfirmar, setVerPasswordConfirmar] = useState(false);

  const [mostrarCambiarAcceso, setMostrarCambiarAcceso] = useState(false);
  const [mostrarCrearCuenta, setMostrarCrearCuenta] = useState(false);

const [crearCuentaForm, setCrearCuentaForm] = useState({
  institucion_id: "",
  nombre: "",
  correo: "",
  password: "",
  confirmar_password: "",
});
const [mensajeCrearCuenta, setMensajeCrearCuenta] = useState("");
const [cargandoCrearCuenta, setCargandoCrearCuenta] = useState(false);

  const [cambiarAccesoForm, setCambiarAccesoForm] = useState({
    institucion_id: "",
    correo_actual: "",
    password_actual: "",
    nuevo_correo: "",
    nueva_password: "",
    confirmar_password: "",
  });

  const [mensajeCambiarAcceso, setMensajeCambiarAcceso] = useState("");
  const [cargandoCambiarAcceso, setCargandoCambiarAcceso] = useState(false);

  const [usuario, setUsuario] = useState(() => {
    const guardado = localStorage.getItem("usuario");
    return guardado ? JSON.parse(guardado) : null;
  });


  const rolActual = normalizarRol(usuario?.rol);
  // Autorizaciones y cambios sensibles: solo administradores.
  const esAdminCuentasProfesores = ["ADMIN", "SUPER_ADMIN"].includes(rolActual);
  // Consulta del seguimiento: también encargados de local de su institución.
  const puedeConsultarCuentasProfesores = ["ADMIN", "SUPER_ADMIN", "ENCARGADO_LOCAL"].includes(rolActual);
  const esRolPortal = ["PADRE", "ESTUDIANTE"].includes(rolActual);

  const puede = (permiso) => puedeRol(rolActual, permiso);

  const puedeAccederMenu = (menuId) => {
    const permitidos = MENU_POR_ROL[rolActual] || [];
    return permitidos.includes("*") || permitidos.includes(menuId);
  };

  const aplicarVistaInicialRol = (rol, setVistaFn, setVentasFn) => {
    const normalizado = normalizarRol(rol);
    const inicial = VISTA_INICIAL_POR_ROL[normalizado] || { vista: "dashboard" };
    setVistaFn(inicial.vista);
    if (inicial.ventas) setVentasFn(inicial.ventas);
  };

  const [vista, setVista] = useState(() => {
    const guardado = JSON.parse(localStorage.getItem("usuario") || "null");
    const rol = normalizarRol(guardado?.rol);
    return VISTA_INICIAL_POR_ROL[rol]?.vista || "dashboard";
  });
  const [resumen, setResumen] = useState(null);

  const [institucionSeleccionadaId, setInstitucionSeleccionadaId] = useState(() => {
    const usuarioGuardado = JSON.parse(localStorage.getItem("usuario") || "null");
    const institucionUsuario = normalizarInstitucionId(usuarioGuardado?.institucion_id);

    if (institucionUsuario) {
      return institucionUsuario;
    }

    const guardada = localStorage.getItem("institucionSeleccionadaId");
    return normalizarInstitucionId(guardada);
  });

  const [productos, setProductos] = useState([]);
  const [productoForm, setProductoForm] = useState({
    nombre: "",
    descripcion: "",
    precio: "",
    stock: "",
    stock_minimo: "",
    categoria: "",
    imagen: "",
  });
  const [editandoProductoId, setEditandoProductoId] = useState(null);
  const [galeriaProductos, setGaleriaProductos] = useState([]);
  const [galeriaBusqueda, setGaleriaBusqueda] = useState("");
  const [galeriaCategoria, setGaleriaCategoria] = useState("TODAS");
  const [cargandoGaleria, setCargandoGaleria] = useState(false);
  const [imagenGaleriaSeleccionada, setImagenGaleriaSeleccionada] = useState(null);
  const [productoGaleriaSeleccionadoId, setProductoGaleriaSeleccionadoId] = useState("");
  const [asignandoImagenGaleria, setAsignandoImagenGaleria] = useState(false);
  const inputGaleriaFotoRef = useRef(null);

  const [alumnos, setAlumnos] = useState([]);
  const [alumnoForm, setAlumnoForm] = useState({
    cedula: "",
    nombres: "",
    apellidos: "",
    curso: "",
    paralelo: "",
    saldo: "",
  });
  const [editandoAlumnoId, setEditandoAlumnoId] = useState(null);
  const [filtroAlumnos, setFiltroAlumnos] = useState("todos");
  const [alumnoDetalle, setAlumnoDetalle] = useState(null);
const [vistaAlumnoDetalle, setVistaAlumnoDetalle] = useState("datos");
const [historialVentasAlumno, setHistorialVentasAlumno] = useState([]);
const [historialRecargasAlumno, setHistorialRecargasAlumno] = useState([]);
const [historialConsumoAlumno, setHistorialConsumoAlumno] = useState([]);
const [ordenDetalleAlumno, setOrdenDetalleAlumno] = useState(null);

  const [inventarioFiltro, setInventarioFiltro] = useState("todos");
  const [inventarioBusqueda, setInventarioBusqueda] = useState("");
  const [inventarioForm, setInventarioForm] = useState({
    producto_id: "",
    tipo: "ENTRADA",
    cantidad: "",
    motivo: "",
  });

  const [recargas, setRecargas] = useState([]);
  const [recargaForm, setRecargaForm] = useState({
    alumno_id: "",
    monto: "",
    metodo_pago: "EFECTIVO",
    numero_comprobante: "",
    fecha_transferencia: "",
    observacion: "",
  });

  const [vistaRecargasInterna, setVistaRecargasInterna] = useState("lista");

const [recargasFiltros, setRecargasFiltros] = useState({
  fecha_inicio: "",
  fecha_fin: "",
  metodo_pago: "todas",
  alumno_id: "",
  texto: "",
});
const [cuentasBancarias, setCuentasBancarias] = useState([]);

// Selección manual de registros de prueba. Solo se muestran controles de borrado
// a ADMIN / SUPER_ADMIN; el backend vuelve a validar el rol.
const [ventasSeleccionadasBorrar, setVentasSeleccionadasBorrar] = useState([]);
const [ordenesProfesorSeleccionadasBorrar, setOrdenesProfesorSeleccionadasBorrar] = useState([]);
const [recargasSeleccionadasBorrar, setRecargasSeleccionadasBorrar] = useState([]);
const [anulandoRecargas, setAnulandoRecargas] = useState(false);
const [corrigiendoMontoRecarga, setCorrigiendoMontoRecarga] = useState(false);
const [cierresSeleccionadosBorrar, setCierresSeleccionadosBorrar] = useState([]);
const [jornadasSeleccionadasBorrar, setJornadasSeleccionadasBorrar] = useState([]);
const [productosMenuSeleccionadosBorrar, setProductosMenuSeleccionadosBorrar] = useState([]);
const [productosStockSeleccionadosBorrar, setProductosStockSeleccionadosBorrar] = useState([]);
const [jornadasHistorial, setJornadasHistorial] = useState([]);
const [eliminandoPruebas, setEliminandoPruebas] = useState(false);
const [eliminandoProductosPrueba, setEliminandoProductosPrueba] = useState(false);

  const [ventas, setVentas] = useState([]);
  const [operadoresVentasRegistrados, setOperadoresVentasRegistrados] = useState([]);
  const [ventaForm, setVentaForm] = useState({
    alumno_id: "",
    profesor_id: "",
    metodo_pago: "EFECTIVO",
    observacion: "",
  });
 const [ventaItems, setVentaItems] = useState([]);

  const [vistaVentasInterna, setVistaVentasInterna] = useState(() => {
    const guardado = JSON.parse(localStorage.getItem("usuario") || "null");
    const rol = normalizarRol(guardado?.rol);
    return VISTA_INICIAL_POR_ROL[rol]?.ventas || "consultar";
  });

  // Seguridad de interfaz:
  // CAJERO y ENCARGADO_LOCAL no consultan el historial de ventas.
  // Dentro de Ventas trabajan únicamente en Nueva Orden.
  useEffect(() => {
    if (
      ["CAJERO", "ENCARGADO_LOCAL"].includes(rolActual) &&
      vistaVentasInterna !== "registrar"
    ) {
      setVistaVentasInterna("registrar");
    }
  }, [rolActual, vistaVentasInterna]);
const [menuComidasAbierto, setMenuComidasAbierto] = useState(true);
const [menuVentasAbierto, setMenuVentasAbierto] = useState(false);
const [menuReportesAbierto, setMenuReportesAbierto] = useState(false);
const [busquedaProductos, setBusquedaProductos] = useState("");
const [busquedaInventario, setBusquedaInventario] = useState("");
const [productoDetalle, setProductoDetalle] = useState(null);
const [productosSeleccionados, setProductosSeleccionados] = useState({});
const [stockDetalle, setStockDetalle] = useState(null);
const [stockTransferencia, setStockTransferencia] = useState(null);
const [bajaStock, setBajaStock] = useState(null);
const [existenciasInventario, setExistenciasInventario] = useState([]);
const [puntosInventario, setPuntosInventario] = useState(["PRINCIPAL"]);
const [puntoInventarioSeleccionado, setPuntoInventarioSeleccionado] = useState("PRINCIPAL");
// Vista administrativa de existencias: independiente del punto de ventas.
const [stockUbicacionConsulta, setStockUbicacionConsulta] = useState("KIOSKO");
const [encerandoPuntoSeguro, setEncerandoPuntoSeguro] = useState(false);
const [puntosOperacion,setPuntosOperacion]=useState([]);
const [jornadaActiva,setJornadaActiva]=useState(() => {
  // Recuperación inmediata tras un refresh/WebView:
  // se usa solo como estado inicial y luego se valida contra el backend.
  try {
    const guardada = JSON.parse(
      localStorage.getItem("jornadaActiva") || "null"
    );

    return guardada?.id ? guardada : null;
  } catch (_error) {
    return null;
  }
});
const [estadoOperativoCaja,setEstadoOperativoCaja]=useState({
  permitido:true,
  estado_operativo:"CARGANDO",
  requiere_abrir_jornada:false,
  requiere_cerrar_pendiente:false,
  jornada:null,
  message:"",
});
const [cargandoEstadoOperativoCaja,setCargandoEstadoOperativoCaja]=useState(false);

// Referencia visual robusta de la caja pendiente.
// Prioridad 1: la jornada que entrega /estado-operativo como CIERRE_PENDIENTE.
// Respaldo: jornadaActiva/localStorage si su fecha operativa es anterior a hoy.
// Esto evita que la marca roja desaparezca al navegar al módulo Cierre de caja.
const jornadaPendienteCierreVisual = null;
const [mostrarSelectorJornada,setMostrarSelectorJornada]=useState(false);
const [mostrarAbrirJornadaAdmin,setMostrarAbrirJornadaAdmin]=useState(false);

useEffect(() => {
  if (!["ADMIN", "SUPER_ADMIN"].includes(rolActual)) return;

  /*
   * REGLA FIJA:
   * ADMINISTRACIÓN nunca tiene jornada propia.
   * Limpia cualquier estado viejo dejado por versiones anteriores.
   */
  setJornadaActiva(null);
  setMostrarAbrirJornadaAdmin(false);

  try {
    localStorage.removeItem("jornadaActiva");
  } catch (_error) {}
}, [rolActual]);

const [puntoJornadaSeleccionado,setPuntoJornadaSeleccionado]=useState("");
const [operadorJornadaCorreo,setOperadorJornadaCorreo]=useState("");
const [operadorJornadaPassword,setOperadorJornadaPassword]=useState("");
const [verPasswordOperadorJornada,setVerPasswordOperadorJornada]=useState(false);
const [mostrarEditarAccesoJornada,setMostrarEditarAccesoJornada]=useState(false);
const [editarPuntoStock,setEditarPuntoStock]=useState(null);
const [cargandoJornada,setCargandoJornada]=useState(false);
useEffect(()=>{
  if(jornadaActiva?.id){
    setMostrarSelectorJornada(false);
  }
},[jornadaActiva?.id]);

// POS NUBE SIN JORNADAS:
// la ubicación se define al iniciar sesión y queda guardada en accesoOperativo.
useEffect(() => {
  setMostrarSelectorJornada(false);
  setMostrarAbrirJornadaAdmin(false);
}, [usuario?.id, usuario?.rol]);

const [mostrarPuntosStock,setMostrarPuntosStock]=useState(false);
const [nuevoPuntoForm,setNuevoPuntoForm]=useState({nombre:"",codigo:"",descripcion:""});
const [mostrarNuevoProductoStock,setMostrarNuevoProductoStock]=useState(false);
const [nuevoProductoStockForm,setNuevoProductoStockForm]=useState({
  nombre:"",
  codigo:"",
  precio:"",
  categoria:"",
  stock_minimo:"",
  cantidad_inicial:"",
  concepto_inicial:"COMPRA",
  observacion_inicial:"",
  ubicacion_inicial:"",
});
const [movimientoStock,setMovimientoStock]=useState(null);
const [panelMovimientoStock,setPanelMovimientoStock]=useState(null);
const [transferenciaLocales,setTransferenciaLocales]=useState(null);
const [institucionesTransferencia,setInstitucionesTransferencia]=useState([]);
const [puntosDestinoLocal,setPuntosDestinoLocal]=useState([]);
const [filtroCategoriaStock,setFiltroCategoriaStock]=useState("");

const [stockSeccion,setStockSeccion]=useState("");
const [stockTipoIngreso,setStockTipoIngreso]=useState("");
const [stockTipoEgreso,setStockTipoEgreso]=useState("");
const [stockBusquedaOperacion,setStockBusquedaOperacion]=useState("");
const [stockFamiliaOperacion,setStockFamiliaOperacion]=useState("TODAS");
const [stockItemsOperacion,setStockItemsOperacion]=useState({});
const [stockCompraForm,setStockCompraForm]=useState({
  proveedor_id:"",
  proveedor_nuevo:"",
  numero_factura:"",
  observacion:"",
});
const [stockOperacionForm,setStockOperacionForm]=useState({
  observacion:"",
  ubicacion_origen:"",
  ubicacion_destino:"",
  institucion_destino_id:"",
  punto_destino_id:"",
  destinatario_cortesia:"",
});
const [proveedoresStock,setProveedoresStock]=useState([]);
const [familiasCatalogoStock,setFamiliasCatalogoStock]=useState([]);
const [importandoProveedoresStock,setImportandoProveedoresStock]=useState(false);
const [importandoFamiliasStock,setImportandoFamiliasStock]=useState(false);
const [stockConfirmacion,setStockConfirmacion]=useState(null);
const [stockResultado,setStockResultado]=useState(null);
const [guardandoStockOperacion,setGuardandoStockOperacion]=useState(false);

const [mostrarReporteStock,setMostrarReporteStock]=useState(false);
const [reporteStock,setReporteStock]=useState([]);
const [cargandoReporteStock,setCargandoReporteStock]=useState(false);
const [reporteStockFiltros,setReporteStockFiltros]=useState({
  fecha_inicio:"",
  fecha_fin:"",
  producto_id:"",
  familia:"",
  tipo:"TODOS",
  ubicacion:"",
});



const familiasOperacionStock = useMemo(() => {
  const valoresProductos = productos
    .filter((p) => p?.activo !== false)
    .map((p) => String(p?.categoria || "").trim())
    .filter(Boolean);

  const valoresCatalogo = (familiasCatalogoStock || [])
    .filter((f) => f?.activo !== false)
    .map((f) => String(f?.nombre || "").trim())
    .filter(Boolean);

  return [...new Set([...valoresProductos, ...valoresCatalogo])]
    .sort((a,b)=>a.localeCompare(b));
}, [productos, familiasCatalogoStock]);

const productosOperacionStock = useMemo(() => {
  const texto = String(stockBusquedaOperacion || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();

  const familia = String(stockFamiliaOperacion || "TODAS").trim();

  const palabrasBusqueda = texto
    .split(/\s+/)
    .map((palabra) => palabra.trim())
    .filter(Boolean);

  return productos
    // Stock operativo debe mostrar los mismos productos activos que Menú Cafetería.
    // Los productos históricos/inactivos permanecen en la base y en reportes,
    // pero no se muestran para nuevas operaciones de stock.
    .filter((p) => p?.activo !== false)
    .filter((p) => {
      if (familia === "TODAS") return true;
      return String(p?.categoria || "").trim() === familia;
    })
    .filter((p) => {
      if (!palabrasBusqueda.length) return true;

      const contenidoProducto = [
        p?.nombre,
        p?.codigo,
        p?.categoria,
        p?.descripcion,
      ]
        .map((v) =>
          String(v || "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
        )
        .join(" ");

      // Búsqueda flexible:
      // basta con que cualquiera de las palabras escritas coincida.
      // Ej.: "avena polaca" encuentra "POLACA 180G".
      return palabrasBusqueda.some((palabra) =>
        contenidoProducto.includes(palabra)
      );
    })
    .sort((a,b)=>String(a.nombre||"").localeCompare(String(b.nombre||"")));
}, [
  productos,
  stockBusquedaOperacion,
  stockFamiliaOperacion,
]);

const [stockEditado, setStockEditado] = useState({});
const inputImportarStockRef = useRef(null);
const inputImportarMenuRef = useRef(null);
const [importandoMenu, setImportandoMenu] = useState(false);
const inputImportarAlumnosRef = useRef(null);
const inputImportarProfesoresRef = useRef(null);

const [mostrarFormularioProducto, setMostrarFormularioProducto] = useState(false);
const [filtroCategoriaProductos, setFiltroCategoriaProductos] = useState("");
const [productoEditando, setProductoEditando] = useState(null);

const [modoNuevaOrden, setModoNuevaOrden] = useState("consumidor_final");
const [tipoUsuarioNuevaOrden, setTipoUsuarioNuevaOrden] = useState("TODOS");
const [busquedaUsuarioNuevaOrden, setBusquedaUsuarioNuevaOrden] = useState("");
const [codigoBarraNuevaOrden, setCodigoBarraNuevaOrden] = useState("");
const [busquedaProductoNuevaOrden, setBusquedaProductoNuevaOrden] = useState("");
const [categoriaNuevaOrden, setCategoriaNuevaOrden] = useState("TODOS");
const [localNuevaOrden, setLocalNuevaOrden] = useState("PRINCIPAL");
const [fechaNuevaOrden, setFechaNuevaOrden] = useState(
  new Date().toISOString().slice(0, 10)
);
const [efectivoRecibidoNuevaOrden, setEfectivoRecibidoNuevaOrden] = useState("");
const formNuevaOrdenRef = useRef(null);
const cabeceraNuevaOrdenRef = useRef(null);
const [topPanelPagoNuevaOrden, setTopPanelPagoNuevaOrden] = useState(176);
const ventaRapidaBloqueadaRef = useRef(false);
// Protección contra doble/triple envío accidental de la misma venta.
const ventaEnvioEnCursoRef = useRef(false);
// Clave estable de la orden mientras no exista confirmación definitiva del backend.
// Si la red corta la respuesta pero PostgreSQL alcanzó a guardar la venta,
// el reintento usa la MISMA clave y el backend devuelve la venta original.
const ventaRequestIdRef = useRef(null);
const [ventaProcesando, setVentaProcesando] = useState(false);
const [mensajeVentaRapida, setMensajeVentaRapida] = useState("");
const mensajeVentaRapidaTimerRef = useRef(null);
const refrescoPostVentaTimerRef = useRef(null);
const egresoEnvioEnCursoRef = useRef(false);
const ventaRapidaCooldownHastaRef = useRef(0);

useEffect(() => {
  const actualizarTopPanelPago = () => {
    const cabecera = cabeceraNuevaOrdenRef.current;

    if (!cabecera) {
      setTopPanelPagoNuevaOrden(176);
      return;
    }

    const rect = cabecera.getBoundingClientRect();

    // Mientras el bloque azul BAR PRINCIPAL / FECHA está más abajo,
    // el panel baja/sube junto con él. Cuando llega a 176px,
    // queda fijado allí y nunca invade la parte superior.
    const topCalculado = Math.max(176, Math.round(rect.bottom + 12));

    setTopPanelPagoNuevaOrden((anterior) =>
      anterior === topCalculado ? anterior : topCalculado
    );
  };

  actualizarTopPanelPago();

  window.addEventListener("scroll", actualizarTopPanelPago, { passive: true });
  window.addEventListener("resize", actualizarTopPanelPago);

  return () => {
    window.removeEventListener("scroll", actualizarTopPanelPago);
    window.removeEventListener("resize", actualizarTopPanelPago);
  };
}, [vista, vistaVentasInterna]);

//////////////////////////////
// PROFESORES
//////////////////////////////

const [vistaProfesoresInterna, setVistaProfesoresInterna] = useState("profesores");

const [profesores, setProfesores] = useState([]);

const [filtroProfesores, setFiltroProfesores] = useState("todos");
const [busquedaProfesores, setBusquedaProfesores] = useState("");
const [mostrarFiltroProfesores, setMostrarFiltroProfesores] = useState(false);

const [profesorForm, setProfesorForm] = useState({
  cedula: "",
  nombres: "",
  apellidos: "",
  email: "",
  codigo: "",
  telefono: "",
  saldo: "",
  es_profesor: true,
});

const [editandoProfesorId, setEditandoProfesorId] = useState(null);
const [profesorDetalle, setProfesorDetalle] = useState(null);
const [vistaProfesorDetalle, setVistaProfesorDetalle] = useState("ordenes");
const [modoCuentasProfesor, setModoCuentasProfesor] = useState("pendientes");
const [historialAnteriorProfesor, setHistorialAnteriorProfesor] = useState([]);
const [cargandoHistorialAnteriorProfesor, setCargandoHistorialAnteriorProfesor] = useState(false);
const [mensajeHistorialAnteriorProfesor, setMensajeHistorialAnteriorProfesor] = useState("");
const [mostrarFormularioProfesor, setMostrarFormularioProfesor] = useState(false);

const [creditosProfesores, setCreditosProfesores] = useState([]);
const [cargandoCreditosProfesores, setCargandoCreditosProfesores] = useState(false);
const [creditoProfesorForm, setCreditoProfesorForm] = useState({
  tipo: "AJUSTE_POSITIVO",
  monto: "",
  comercio: "POS NUBE",
  observacion: "",
});
const [creditoProfesorAdminPassword, setCreditoProfesorAdminPassword] = useState("");
const [creditoProfesorLimite, setCreditoProfesorLimite] = useState("");
const [verCreditoProfesorAdminPassword, setVerCreditoProfesorAdminPassword] = useState(false);
const [guardandoAutorizacionCreditoProfesor, setGuardandoAutorizacionCreditoProfesor] = useState(false);

useEffect(() => {
  if (profesorDetalle?.id) {
    setCreditoProfesorLimite(
      String(Number(profesorDetalle.limite_credito || 0))
    );
  }
}, [profesorDetalle?.id, profesorDetalle?.limite_credito]);
const [recargaProfesorForm, setRecargaProfesorForm] = useState({
  monto: "",
  metodo_pago: "EFECTIVO",
  numero_comprobante: "",
  fecha_transferencia: "",
  observacion: "",
});
const [guardandoRecargaProfesor, setGuardandoRecargaProfesor] = useState(false);
const [mostrarModalRecargaProfesor, setMostrarModalRecargaProfesor] = useState(false);
const [mostrarCruceRol, setMostrarCruceRol] = useState(false);
const [fechaCorteCruceRol, setFechaCorteCruceRol] = useState("");
const [referenciaCruceRol, setReferenciaCruceRol] = useState("");
const [observacionCruceRol, setObservacionCruceRol] = useState("");
const [consumosCruceRol, setConsumosCruceRol] = useState([]);
const [seleccionCruceRol, setSeleccionCruceRol] = useState([]);
const [cargandoCruceRol, setCargandoCruceRol] = useState(false);
const [guardandoCruceRol, setGuardandoCruceRol] = useState(false);
const [solicitudCruceRol, setSolicitudCruceRol] = useState("");

const [creditosProfesoresFiltros, setCreditosProfesoresFiltros] = useState({
  fecha_inicio: "",
  fecha_fin: "",
  texto: "",
});

   const [ventasFiltros, setVentasFiltros] = useState({
  tipo_fecha: "created_at",
  fecha_inicio: "",
  fecha_fin: "",
  tipo_orden: "",
  orden_id: "",
  ubicacion: "",
  operador: "",
  estado: "ENTREGADA",
  metodo_pago: "todos",
  alumno_id: "",
  texto: "",
});

const [productosFiltros, setProductosFiltros] = useState({
  fecha_inicio: "",
  fecha_fin: "",
  operador: "",
  ubicacion: "",
  metodo_pago: "",
  comprado: "",
  texto: "",
});

const [productosVendidos, setProductosVendidos] = useState([]);
const [detalleProductosVendidos, setDetalleProductosVendidos] = useState([]);

  const [cierreCajaFiltros, setCierreCajaFiltros] = useState({
    fecha_inicio: "",
    fecha_fin: "",
    punto_id: "",
  });
  const [mostrarReporteCierres, setMostrarReporteCierres] = useState(false);
  const [reporteCierresConsultado, setReporteCierresConsultado] = useState(false);

  const [productosPorDiaFiltros, setProductosPorDiaFiltros] = useState({
  fecha_inicio: "",
  fecha_fin: "",
  ubicacion: "",
  comprado: "",
  texto: "",
});

const [productosVendidosPorDia, setProductosVendidosPorDia] = useState([]);

const [egresosFiltros, setEgresosFiltros] = useState({
  fecha_inicio: "",
  fecha_fin: "",
  texto: "",
});

const [egresosDiarios, setEgresosDiarios] = useState([]);
const [egresosSeleccionadosBorrar, setEgresosSeleccionadosBorrar] = useState([]);
const [mostrarCrearEgreso, setMostrarCrearEgreso] = useState(false);
const [editandoEgresoId, setEditandoEgresoId] = useState(null);
const [cierresCaja, setCierresCaja] = useState([]);
const [cajasPendientesCierre, setCajasPendientesCierre] = useState([]);
const [mostrarCrearCierre, setMostrarCrearCierre] = useState(false);
// Selector administrativo de caja pendiente.
// Solo sirve para elegir operador + punto; NO crea jornada para ADMIN/SUPER_ADMIN.
const [mostrarSeleccionCajaAdminCierre, setMostrarSeleccionCajaAdminCierre] = useState(false);
const [fechaCierreAdminSeleccionada, setFechaCierreAdminSeleccionada] = useState(() => obtenerFechaEcuadorISO());
const [cierreDetalle, setCierreDetalle] = useState(null);
const [guardandoCierre, setGuardandoCierre] = useState(false);
const [cargandoCierres, setCargandoCierres] = useState(false);
const [resumenCierreServidor, setResumenCierreServidor] = useState(null);
// Jornada elegida exclusivamente para realizar un cierre desde ADMIN/SUPER_ADMIN.
// No convierte al administrador en operador ni se guarda como jornada activa.
const [jornadaCierreSeleccionada, setJornadaCierreSeleccionada] = useState(null);
const [cierreConsolidado, setCierreConsolidado] = useState(null);
const [cargandoConsolidado, setCargandoConsolidado] = useState(false);
const [formatoDescargaConsolidado, setFormatoDescargaConsolidado] = useState("EXCEL");

const cajasPendientesVisuales = (() => {
  // POS NUBE SIN JORNADAS:
  // una caja pendiente existe únicamente si el backend detecta movimientos reales
  // posteriores al último cierre de ese operador + punto.
  const origen = Array.isArray(cajasPendientesCierre)
    ? cajasPendientesCierre
    : [];

  const unicas = new Map();

  origen.forEach((fila) => {
    const usuarioId = Number(
      fila?.usuario_id ||
      fila?.operador_id ||
      0
    );
    const puntoId = Number(fila?.punto_id || 0);
    const puntoNombre = String(fila?.punto_nombre || "PUNTO")
      .trim()
      .toUpperCase();

    const clave = `${usuarioId}-${puntoId}-${puntoNombre}`;

    if (!unicas.has(clave)) {
      unicas.set(clave, {
        ...fila,
        id: Number(fila?.id || fila?.caja_id || 0),
        fecha_operativa_texto:
          fila?.fecha_operativa_texto ||
          fila?.fecha_operativa ||
          obtenerFechaEcuadorISO(),
      });
    }
  });

  return Array.from(unicas.values()).filter((fila) => fila.id);
})();

// ADMIN / SUPER_ADMIN no trabajan con una jornada propia.
// Para cerrar caja desde administración se muestran las jornadas ABIERTAS
// de los operadores y el administrador elige exactamente cuál caja cerrar.
const cajasAbiertasAdmin = (() => {
  if (!["SUPER_ADMIN", "ADMIN"].includes(rolActual)) return [];
  return cajasPendientesVisuales;
})();

const [cierreForm, setCierreForm] = useState({
  fecha: obtenerFechaEcuadorISO(),
  negocio: "POS NUBE",
  tarjeta_manual: "0",
  transferencia_manual: "0",
  observacion: "",
  denominaciones: {
    billete_1: "", billete_2: "", billete_5: "", billete_10: "",
    billete_20: "", billete_50: "", billete_100: "",
    moneda_001: "", moneda_005: "", moneda_010: "",
    moneda_025: "", moneda_050: "", moneda_1: "",
  },
});

const [egresoForm, setEgresoForm] = useState({
  // "negocio" se conserva internamente por compatibilidad con backend/reportes.
  // El valor se fija automáticamente desde la institución activa.
  negocio: "",
  fecha: "",
  nombre_egreso: "",
  proveedor_id: "",
  proveedor_nombre: "",
  total: "",
  descripcion: "",
  estado: "ACTIVO",
  numero_factura: "",
  tipo_documento: "FACTURA",
  tipo_egreso: "Efectivo",
});

  const [cuentaForm, setCuentaForm] = useState({
    correo: "",
    password_actual: "",
    nueva_password: "",
    confirmar_password: "",
  });
  const [guardandoCuenta, setGuardandoCuenta] = useState(false);

  const obtenerInstitucionActivaId = () => {
    const usuarioGuardado = JSON.parse(localStorage.getItem("usuario") || "null");

    const desdeUsuario = normalizarInstitucionId(usuario?.institucion_id);
    if (desdeUsuario) return desdeUsuario;

    const desdeUsuarioGuardado = normalizarInstitucionId(usuarioGuardado?.institucion_id);
    if (desdeUsuarioGuardado) return desdeUsuarioGuardado;

    const guardada = localStorage.getItem("institucionSeleccionadaId");
    return normalizarInstitucionId(guardada);
  };

  const institucionActivaId = obtenerInstitucionActivaId();

  const institucionActiva = useMemo(() => {
    return (
      INSTITUCIONES.find((i) => Number(i.id) === Number(institucionActivaId)) || {
        id: institucionActivaId,
        nombre: "Institución asignada",
      }
    );
  }, [institucionActivaId]);

  const obtenerCedulaAlumno = (alumno) => {
    return (
      alumno?.cedula ||
      alumno?.codigo ||
      alumno?.numero_cedula ||
      alumno?.identificacion ||
      alumno?.documento ||
      ""
    );
  };

  const obtenerNombreAlumno = (alumno) => {
    if (!alumno) return "-";
    const nombre = `${alumno.nombres || ""} ${alumno.apellidos || ""}`.trim();
    return nombre || obtenerCedulaAlumno(alumno) || `Alumno #${alumno.id}`;
  };

  const alumnosActivos = useMemo(() => {
    return alumnos.filter((a) => a.activo !== false);
  }, [alumnos]);

  const alumnosFiltrados = useMemo(() => {
    if (filtroAlumnos === "todos") return alumnos;
    if (filtroAlumnos === "inactivos") {
      return alumnos.filter((a) => a.activo === false);
    }
    return alumnos.filter((a) => a.activo !== false);
  }, [alumnos, filtroAlumnos]);

  const productosActivos = useMemo(() => {
    return productos.filter((p) => p.activo !== false);
  }, [productos]);

  const productosFiltrados = useMemo(() => {
    return productos;
  }, [productos]);

  const profesoresFiltrados = useMemo(() => {
    const texto = busquedaProfesores.trim().toLowerCase();

    // Listado operativo: un profesor eliminado queda activo=false y
    // desaparece de la vista normal. El registro histórico NO se borra.
    return profesores
      .filter((profesor) => profesor.activo !== false)
      .filter((profesor) => {
        if (!texto) return true;

        const nombres = String(profesor.nombres || "").toLowerCase();
        const apellidos = String(profesor.apellidos || "").toLowerCase();
        const cedula = String(profesor.cedula || "").toLowerCase();
        const nombreCompleto = `${nombres} ${apellidos}`.trim();

        return (
          nombres.includes(texto) ||
          apellidos.includes(texto) ||
          cedula.includes(texto) ||
          nombreCompleto.includes(texto)
        );
      });
  }, [profesores, busquedaProfesores]);

  const productosInventario = useMemo(() => {
    const texto = inventarioBusqueda.trim().toLowerCase();

    let lista = productos.filter((p) => p.activo !== false);

    if (texto) {
      lista = lista.filter((p) => {
        const nombre = (p.nombre || "").toLowerCase();
        const categoria = (p.categoria || "").toLowerCase();
        const identificador = String(p.id || "");

        return (
          nombre.includes(texto) ||
          categoria.includes(texto) ||
          identificador.includes(texto)
        );
      });
    }

    if (inventarioFiltro === "bajo") {
      lista = lista.filter((p) => {
        const stock = Number(p.stock || 0);
        const stockMinimo = Number(p.stock_minimo || 0);
        return stock > 0 && stock <= stockMinimo;
      });
    }

    if (inventarioFiltro === "agotado") {
      lista = lista.filter((p) => Number(p.stock || 0) <= 0);
    }

    if (inventarioFiltro === "normal") {
      lista = lista.filter((p) => {
        const stock = Number(p.stock || 0);
        const stockMinimo = Number(p.stock_minimo || 0);
        return stock > stockMinimo;
      });
    }

    return lista;
  }, [productos, inventarioBusqueda, inventarioFiltro]);

  const inventarioResumen = useMemo(() => {
    const lista = productosActivos;
    const totalProductos = lista.length;

    const agotados = lista.filter((p) => Number(p.stock || 0) <= 0).length;

    const bajos = lista.filter((p) => {
      const stock = Number(p.stock || 0);
      const stockMinimo = Number(p.stock_minimo || 0);
      return stock > 0 && stock <= stockMinimo;
    }).length;

    const valorInventario = lista.reduce((acc, p) => {
      const stock = Number(p.stock || 0);
      const precio = Number(p.precio || 0);
      return acc + stock * precio;
    }, 0);

    return {
      totalProductos,
      agotados,
      bajos,
      valorInventario,
    };
  }, [productosActivos]);

  const reporteResumen = useMemo(() => {
    const totalRecargas = recargas.reduce((acc, r) => acc + Number(r.monto || 0), 0);
    const totalVentas = ventas.reduce((acc, v) => acc + Number(v.total || 0), 0);
    const ventasEfectivo = ventas
      .filter((v) => v.metodo_pago === "EFECTIVO")
      .reduce((acc, v) => acc + Number(v.total || 0), 0);
    const ventasTransferencia = ventas
      .filter((v) => v.metodo_pago === "TRANSFERENCIA")
      .reduce((acc, v) => acc + Number(v.total || 0), 0);
    const ventasRecarga = ventas
      .filter((v) => v.metodo_pago === "SALDO")
      .reduce((acc, v) => acc + Number(v.total || 0), 0);
    const saldoTotalAlumnos = alumnosActivos.reduce(
      (acc, a) => acc + Number(a.saldo || 0),
      0
    );

    return {
      totalRecargas,
      totalVentas,
      ventasEfectivo,
      ventasTransferencia,
      ventasRecarga,
      saldoTotalAlumnos,
    };
  }, [recargas, ventas, alumnosActivos]);

  const recargasEnriquecidas = useMemo(() => {
  return recargas.map((recarga) => {
    const esProfesor =
      String(recarga.origen_registro || "").toUpperCase() === "PROFESOR";
    const alumno = !esProfesor
      ? alumnos.find((a) => String(a.id) === String(recarga.alumno_id))
      : null;
    const nombrePersona = alumno
      ? obtenerNombreAlumno(alumno)
      : `${recarga.nombres || ""} ${recarga.apellidos || ""}`.trim() ||
        (esProfesor ? "Profesor" : "Alumno");

    return {
      ...recarga,
      alumno_nombre: nombrePersona,
      persona_tipo: esProfesor ? "Profesor" : "Alumno",
      fecha_base: recarga.created_at || recarga.fecha || null,
      operador_nombre:
        recarga.usuario_nombre ||
        recarga.usuario_correo ||
        usuario?.nombre ||
        usuario?.correo ||
        "Sistema",
      estado_visual: recarga.estado || "ACEPTADA",
      documento_visual:
        recarga.numero_comprobante ||
        (recarga.metodo_pago === "TRANSFERENCIA" ? "Sin comprobante" : "-"),
      dinero_entregado: Number(recarga.monto || 0),
      dinero_recargado: Number(recarga.monto || 0),
      tipo_visual:
        recarga.metodo_pago === "TRANSFERENCIA"
          ? "Transferencia"
          : recarga.metodo_pago === "EFECTIVO"
          ? "Efectivo"
          : recarga.metodo_pago || "-",
    };
  });
}, [recargas, alumnos, usuario]);

const recargasFiltradas = useMemo(() => {
  let lista = [...recargasEnriquecidas];

  if (recargasFiltros.metodo_pago !== "todas") {
    lista = lista.filter(
      (recarga) => recarga.metodo_pago === recargasFiltros.metodo_pago
    );
  }

  if (recargasFiltros.alumno_id) {
    lista = lista.filter(
      (recarga) =>
        String(recarga.alumno_id || "") === String(recargasFiltros.alumno_id)
    );
  }

  if (recargasFiltros.fecha_inicio) {
    lista = lista.filter((recarga) => {
      const fecha = formatearFechaInput(recarga.fecha_base);
      return fecha && fecha >= recargasFiltros.fecha_inicio;
    });
  }

  if (recargasFiltros.fecha_fin) {
    lista = lista.filter((recarga) => {
      const fecha = formatearFechaInput(recarga.fecha_base);
      return fecha && fecha <= recargasFiltros.fecha_fin;
    });
  }

  const texto = recargasFiltros.texto.trim().toLowerCase();
  if (texto) {
    lista = lista.filter((recarga) => {
      const nombre = (recarga.alumno_nombre || "").toLowerCase();
      const tipo = (recarga.tipo_visual || "").toLowerCase();
      const observacion = (recarga.observacion || "").toLowerCase();
      const documento = String(recarga.documento_visual || "").toLowerCase();
      const numeroOrden = String(recarga.id || "").toLowerCase();
      const numeroOrdenConPrefijo = `#${numeroOrden}`;

      return (
        nombre.includes(texto) ||
        tipo.includes(texto) ||
        observacion.includes(texto) ||
        documento.includes(texto) ||
        numeroOrden.includes(texto.replace(/^#/, "")) ||
        numeroOrdenConPrefijo.includes(texto)
      );
    });
  }

  return lista.sort((a, b) => {
    const fechaA = new Date(a.fecha_base || 0).getTime();
    const fechaB = new Date(b.fecha_base || 0).getTime();
    return fechaB - fechaA;
  });
}, [recargasEnriquecidas, recargasFiltros]);

const totalRecargasVista = useMemo(() => {
  return recargasFiltradas.reduce(
    (acc, recarga) => acc + Number(recarga.dinero_recargado || 0),
    0
  );
}, [recargasFiltradas]);

  const ventaItemsCalculados = useMemo(() => {
    return ventaItems.map((item) => {
      const producto = productosActivos.find(
        (p) => String(p.id) === String(item.producto_id)
      );

      const cantidad = Number(item.cantidad || 0);
      const precio = Number(producto?.precio || 0);
      const total = cantidad > 0 ? cantidad * precio : 0;

      return {
        ...item,
        producto,
        cantidad,
        precio,
        total,
      };
    });
  }, [ventaItems, productosActivos]);

  const totalVentaCalculado = useMemo(() => {
    return ventaItemsCalculados.reduce((acc, item) => acc + Number(item.total || 0), 0);
  }, [ventaItemsCalculados]);

  const alumnoVentaSeleccionado = useMemo(() => {
    return alumnosActivos.find((a) => String(a.id) === String(ventaForm.alumno_id)) || null;
  }, [alumnosActivos, ventaForm.alumno_id]);

  const profesorVentaSeleccionado = useMemo(() => {
    return profesores.find(
      (p) =>
        p.activo !== false &&
        String(p.id) === String(ventaForm.profesor_id)
    ) || null;
  }, [profesores, ventaForm.profesor_id]);

  const ventasEnriquecidas = useMemo(() => {
    return ventas.map((venta) => {
      const alumno = alumnos.find((a) => String(a.id) === String(venta.alumno_id));
      const nombreAlumno = alumno
        ? obtenerNombreAlumno(alumno)
        : venta.alumno_id
        ? `Alumno #${venta.alumno_id}`
        : "Consumidor final";

      const metodoVisual =
        venta.metodo_pago === "SALDO"
          ? "RECARGA"
          : venta.metodo_pago === "CREDITO"
          ? "CRÉDITO ALUMNO"
          : venta.metodo_pago === "CREDITO_PROFESOR"
          ? "CUENTAS POR PAGAR"
          : venta.metodo_pago || "EFECTIVO";

      const puntoVenta = (puntosOperacion || []).find(
        (punto) =>
          Number(punto?.id || 0) === Number(venta?.punto_id || 0)
      );

      return {
        ...venta,
        alumno_nombre: nombreAlumno,
        metodo_visual: metodoVisual,
        fecha_base: venta.created_at || venta.fecha || null,
        items: Array.isArray(venta.items)
          ? venta.items
          : Array.isArray(venta.detalles)
          ? venta.detalles
          : [],
        operador_visual:
          venta.operador ||
          venta.operador_nombre ||
          venta.operador_correo ||
          "Sistema",
        ubicacion_visual: normalizarUbicacionFrontend(
          puntoVenta?.nombre ||
            venta.ubicacion_visual ||
            venta.ubicacion ||
            "PRINCIPAL",
          institucionActivaId
        ),
      };
    });
  }, [ventas, alumnos, institucionActivaId, puntosOperacion]);

  const operadoresVentasDisponibles = useMemo(() => {
    let listaVentas = [...ventasEnriquecidas];

    if (ventasFiltros.fecha_inicio) {
      listaVentas = listaVentas.filter((venta) => {
        const fecha = formatearFechaInput(venta.fecha_base);
        return fecha && fecha >= ventasFiltros.fecha_inicio;
      });
    }

    if (ventasFiltros.fecha_fin) {
      listaVentas = listaVentas.filter((venta) => {
        const fecha = formatearFechaInput(venta.fecha_base);
        return fecha && fecha <= ventasFiltros.fecha_fin;
      });
    }

    if (ventasFiltros.ubicacion) {
      const ubicacionFiltro = normalizarUbicacionFrontend(
        ventasFiltros.ubicacion,
        institucionActivaId
      );

      listaVentas = listaVentas.filter(
        (venta) =>
          normalizarUbicacionFrontend(
            venta.ubicacion_visual || venta.ubicacion || "PRINCIPAL",
            institucionActivaId
          ) === ubicacionFiltro
      );
    }

    const mapa = new Map();

    (operadoresVentasRegistrados || []).forEach((op) => {
      const nombre = String(op?.nombre || op?.correo || "").trim();
      if (!nombre) return;

      mapa.set(nombre, {
        id: Number(op?.id || 0) || null,
        nombre,
        correo: String(op?.correo || "").trim(),
      });
    });

    listaVentas.forEach((venta) => {
      const nombre = String(venta?.operador_visual || "").trim();
      if (!nombre || nombre === "Sistema") return;

      // IMPORTANTE:
      // las ventas históricas NO crean nuevas opciones en el selector.
      // Solo se conserva la lista real de usuarios de la institución activa.
      if (!mapa.has(nombre)) {
        return;
      }
    });

    return Array.from(mapa.values()).sort((a, b) =>
      String(a.nombre).localeCompare(String(b.nombre))
    );
  }, [
    ventasEnriquecidas,
    operadoresVentasRegistrados,
    ventasFiltros.fecha_inicio,
    ventasFiltros.fecha_fin,
    ventasFiltros.ubicacion,
    institucionActivaId,
  ]);

  const ventasFiltradas = useMemo(() => {
    let lista = [...ventasEnriquecidas];

    if (ventasFiltros.metodo_pago !== "todos") {
      lista = lista.filter((venta) => {
        if (ventasFiltros.metodo_pago === "RECARGA") {
          return venta.metodo_visual === "RECARGA";
        }
        return venta.metodo_pago === ventasFiltros.metodo_pago;
      });
    }

    if (ventasFiltros.alumno_id) {
      lista = lista.filter(
        (venta) => String(venta.alumno_id || "") === String(ventasFiltros.alumno_id)
      );
    }

    if (ventasFiltros.ubicacion) {
      const ubicacionFiltro = normalizarUbicacionFrontend(
        ventasFiltros.ubicacion,
        institucionActivaId
      );

      lista = lista.filter(
        (venta) =>
          normalizarUbicacionFrontend(
            venta.ubicacion_visual || venta.ubicacion || "PRINCIPAL",
            institucionActivaId
          ) === ubicacionFiltro
      );
    }

    if (ventasFiltros.operador) {
      const operadorSeleccionado = operadoresVentasDisponibles.find(
        (op) => String(op?.id || "") === String(ventasFiltros.operador)
      );

      lista = lista.filter((venta) => {
        const ventaOperadorId = Number(venta?.operador_id || 0);
        const nombreVenta = String(venta?.operador_visual || "").trim();

        if (operadorSeleccionado?.id && ventaOperadorId) {
          return Number(ventaOperadorId) === Number(operadorSeleccionado.id);
        }

        return (
          nombreVenta === String(operadorSeleccionado?.nombre || "").trim()
        );
      });
    }

    if (ventasFiltros.fecha_inicio) {
      lista = lista.filter((venta) => {
        const fecha = formatearFechaInput(venta.fecha_base);
        return fecha && fecha >= ventasFiltros.fecha_inicio;
      });
    }

    if (ventasFiltros.fecha_fin) {
      lista = lista.filter((venta) => {
        const fecha = formatearFechaInput(venta.fecha_base);
        return fecha && fecha <= ventasFiltros.fecha_fin;
      });
    }

    if (ventasFiltros.orden_id.trim()) {
      lista = lista.filter((venta) =>
        String(venta.id || "").includes(ventasFiltros.orden_id.trim())
      );
    }

    const texto = ventasFiltros.texto.trim().toLowerCase();
    if (texto) {
      lista = lista.filter((venta) => {
        const metodo = (venta.metodo_visual || "").toLowerCase();
        const alumno = (venta.alumno_nombre || "").toLowerCase();
        const operador = (venta.operador_visual || "").toLowerCase();
        const observacion = (venta.observacion || "").toLowerCase();
        const id = String(venta.id || "");
        const total = String(venta.total || "");

        return (
          metodo.includes(texto) ||
          alumno.includes(texto) ||
          operador.includes(texto) ||
          observacion.includes(texto) ||
          id.includes(texto) ||
          total.includes(texto)
        );
      });
    }

    return lista.sort((a, b) => {
      const fechaA = new Date(a.fecha_base || 0).getTime();
      const fechaB = new Date(b.fecha_base || 0).getTime();
      return fechaB - fechaA;
    });
  }, [ventasEnriquecidas, ventasFiltros]);

    const resumenVentasVista = useMemo(() => {
    const totalVentas = ventasFiltradas.length;
    const montoTotal = ventasFiltradas.reduce(
      (acc, venta) => acc + Number(venta.total || 0),
      0
    );

    const montoEfectivo = ventasFiltradas
      .filter((venta) => venta.metodo_pago === "EFECTIVO")
      .reduce((acc, venta) => acc + Number(venta.total || 0), 0);

    const montoTransferencia = ventasFiltradas
      .filter((venta) => venta.metodo_pago === "TRANSFERENCIA")
      .reduce((acc, venta) => acc + Number(venta.total || 0), 0);

    const montoRecarga = ventasFiltradas
      .filter((venta) => venta.metodo_visual === "RECARGA")
      .reduce((acc, venta) => acc + Number(venta.total || 0), 0);

    return {
      totalVentas,
      montoTotal,
      montoEfectivo,
      montoTransferencia,
      montoRecarga,
    };
  }, [ventasFiltradas]);

  const limpiarFiltrosCierreCaja = () => {
    setCierreCajaFiltros({
      fecha_inicio: "",
      fecha_fin: "",
      punto_id: "",
    });
  };


  const exportarReporteCierresExcel = () => {
    if (!cierresCaja.length) {
      alert("No hay cierres para exportar con los filtros actuales.");
      return;
    }

    try {
      const datos = cierresCaja.map((c) => ({
        "Código cierre": obtenerCodigoCierre(c),
        "Fecha": formatearSoloFecha(c.fecha),
        "Ubicación": c.punto_nombre || "HISTÓRICO",
        "Jornada": c.jornada_id ? `#${c.jornada_id}` : "-",
        "Operador": c.usuario_nombre || c.usuario_correo || "Sistema",
        "Hora apertura": c.periodo_desde_ecuador || "-",
        "Hora cierre": c.periodo_hasta_ecuador || "-",
        "Subtotal recargas": Number(subtotalRecargasCierre(c) || 0),
        "Subtotal ventas": Number(subtotalVentasCierre(c) || 0),
        "Subtotal egresos": Number(subtotalEgresosCierre(c) || 0),
        "Efectivo esperado": Number(efectivoEsperadoCierre(c) || 0),
        "Efectivo contado": Number(c.efectivo_contado || 0),
        "Diferencia": Number(c.diferencia_general || 0),
        "Gran total": Number(granTotalCierre(c) || 0),
        "Observación":
          c.observacion_automatica || c.observacion || "",
      }));

      const worksheet = XLSX.utils.json_to_sheet(datos);

      worksheet["!cols"] = [
        { wch: 28 }, // Código
        { wch: 14 }, // Fecha
        { wch: 18 }, // Ubicación
        { wch: 12 }, // Jornada
        { wch: 30 }, // Operador
        { wch: 22 }, // Apertura
        { wch: 22 }, // Cierre
        { wch: 18 }, // Recargas
        { wch: 18 }, // Ventas
        { wch: 18 }, // Egresos
        { wch: 18 }, // Esperado
        { wch: 18 }, // Contado
        { wch: 16 }, // Diferencia
        { wch: 16 }, // Gran total
        { wch: 28 }, // Observación
      ];

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Cierres de caja");

      const desde = cierreCajaFiltros.fecha_inicio || "todos";
      const hasta = cierreCajaFiltros.fecha_fin || "todos";

      XLSX.writeFile(
        workbook,
        `cierres_caja_${desde}_${hasta}.xlsx`
      );
    } catch (error) {
      console.error("Error exportando cierres a Excel:", error);
      alert("No se pudo exportar el reporte de cierres.");
    }
  };

  const cierreCajaResumen = useMemo(() => {
    let ventasLista = [...ventasEnriquecidas];
    let recargasLista = [...recargasEnriquecidas];

    if (cierreCajaFiltros.fecha_inicio) {
      ventasLista = ventasLista.filter((venta) => {
        const fecha = formatearFechaInput(venta.fecha_base);
        return fecha && fecha >= cierreCajaFiltros.fecha_inicio;
      });

      recargasLista = recargasLista.filter((recarga) => {
        const fecha = formatearFechaInput(recarga.fecha_base);
        return fecha && fecha >= cierreCajaFiltros.fecha_inicio;
      });
    }

    if (cierreCajaFiltros.fecha_fin) {
      ventasLista = ventasLista.filter((venta) => {
        const fecha = formatearFechaInput(venta.fecha_base);
        return fecha && fecha <= cierreCajaFiltros.fecha_fin;
      });

      recargasLista = recargasLista.filter((recarga) => {
        const fecha = formatearFechaInput(recarga.fecha_base);
        return fecha && fecha <= cierreCajaFiltros.fecha_fin;
      });
    }

    const ventasEfectivo = ventasLista
      .filter((v) => v.metodo_pago === "EFECTIVO")
      .reduce((acc, v) => acc + Number(v.total || 0), 0);

    const ventasTransferencia = ventasLista
      .filter((v) => v.metodo_pago === "TRANSFERENCIA")
      .reduce((acc, v) => acc + Number(v.total || 0), 0);

    const ventasSaldo = ventasLista
      .filter((v) => v.metodo_visual === "RECARGA")
      .reduce((acc, v) => acc + Number(v.total || 0), 0);

    const recargasEfectivo = recargasLista
      .filter((r) => r.metodo_pago === "EFECTIVO")
      .reduce((acc, r) => acc + Number(r.monto || 0), 0);

    const recargasTransferencia = recargasLista
      .filter((r) => r.metodo_pago === "TRANSFERENCIA")
      .reduce((acc, r) => acc + Number(r.monto || 0), 0);

    const totalVentas =
      ventasEfectivo + ventasTransferencia + ventasSaldo;

    const totalRecargas =
      recargasEfectivo + recargasTransferencia;

    const totalGeneral = totalVentas + totalRecargas;

    return {
      ventasEfectivo,
      ventasTransferencia,
      ventasSaldo,
      recargasEfectivo,
      recargasTransferencia,
      totalVentas,
      totalRecargas,
      totalGeneral,
    };
  }, [ventasEnriquecidas, recargasEnriquecidas, cierreCajaFiltros]);

  const creditosProfesoresFiltrados = useMemo(() => {
    const texto = String(
      creditosProfesoresFiltros.texto || ""
    )
      .trim()
      .toLowerCase();

    return creditosProfesores.filter((movimiento) => {
      if (!texto) return true;

      const profesor = `${movimiento.nombres || ""} ${
        movimiento.apellidos || ""
      }`.toLowerCase();

      const comercio = String(
        movimiento.comercio || ""
      ).toLowerCase();

      const usuarioMovimiento = String(
        movimiento.usuario_nombre ||
          movimiento.usuario_correo ||
          ""
      ).toLowerCase();

      const tipo = String(
        movimiento.tipo || ""
      ).toLowerCase();

      return (
        profesor.includes(texto) ||
        comercio.includes(texto) ||
        usuarioMovimiento.includes(texto) ||
        tipo.includes(texto)
      );
    });
  }, [creditosProfesores, creditosProfesoresFiltros.texto]);

  // Seguimiento de cobro de profesores: lectura solamente.
  // No usar saldo_nuevo: es un saldo de movimiento, NO lo que resta de cada compra.
  const consumosProfesorPendientes = useMemo(() => {
    const profesorId = Number(profesorDetalle?.id || 0);
    const institucionId = Number(profesorDetalle?.institucion_id || 0);
    if (!profesorId || !institucionId) return [];

    const idsVistos = new Set();
    return creditosProfesoresFiltrados
      .filter((movimiento) => {
        const id = Number(movimiento.id || 0);
        if (!id || idsVistos.has(id)) return false;
        if (Number(movimiento.profesor_id) !== profesorId) return false;
        if (Number(movimiento.institucion_id) !== institucionId) return false;
        if (String(movimiento.tipo || "").trim().toUpperCase() !== "CONSUMO") return false;
        if (String(movimiento.estado || "ACTIVO").trim().toUpperCase() === "ANULADO") return false;
        const pendiente = Number(movimiento.saldo_pendiente);
        if (!Number.isFinite(pendiente) || pendiente <= 0.005) return false;
        idsVistos.add(id);
        return true;
      })
      .sort((a, b) => {
        const fechaA = new Date(a.created_at || 0).getTime() || 0;
        const fechaB = new Date(b.created_at || 0).getTime() || 0;
        return fechaA - fechaB || Number(a.id || 0) - Number(b.id || 0);
      });
  }, [creditosProfesoresFiltrados, profesorDetalle?.id, profesorDetalle?.institucion_id]);

  const totalConsumosProfesorPendientes = useMemo(
    () => consumosProfesorPendientes.reduce(
      (total, m) => total + Math.round(Number(m.saldo_pendiente || 0) * 100), 0
    ) / 100,
    [consumosProfesorPendientes]
  );

  // Descripción únicamente informativa. Nunca altera la deuda ni los movimientos.
  // Usa detalles adjuntos al consumo o de una venta ya cargada; no consulta
  // masivamente /api/ventas, para evitar bloqueos de PostgreSQL.
  const describirProductosConsumoProfesor = (movimiento, ordenesDisponibles = ventasEnriquecidas) => {
    const idVenta = Number(movimiento?.venta_id || 0);
    const idProfesor = Number(movimiento?.profesor_id || 0);
    const idInstitucion = Number(movimiento?.institucion_id || 0);
    const venta = idVenta && Array.isArray(ordenesDisponibles)
      ? ordenesDisponibles.find((v) =>
          Number(v.id) === idVenta &&
          Number(v.profesor_id) === idProfesor &&
          Number(v.institucion_id) === idInstitucion
        )
      : null;
    const detalles = [
      movimiento?.items, movimiento?.detalles, movimiento?.productos_detalle,
      venta?.items, venta?.detalles
    ].find((lista) => Array.isArray(lista) && lista.length > 0);
    if (!detalles) return "Detalle no disponible";
    return detalles.map((item) => {
      const nombre = String(item?.producto_nombre || item?.nombre || item?.descripcion ||
        (item?.producto_id ? `Producto #${item.producto_id}` : "Producto sin nombre"));
      const cantidad = Number(item?.cantidad);
      return `${Number.isFinite(cantidad) && cantidad > 0 ? cantidad : 1} x ${nombre}`;
    }).join(", ");
  };

  const obtenerEstadoStock = (producto) => {
    const stock = Number(producto.stock || 0);
    const stockMinimo = Number(producto.stock_minimo || 0);

    if (stock <= 0) {
      return { texto: "Agotado", estilo: styles.badgeAgotado };
    }

    if (stock <= stockMinimo) {
      return { texto: "Stock bajo", estilo: styles.badgeBajo };
    }

    return { texto: "Normal", estilo: styles.badgeNormal };
  };

  const limpiarFormularioProducto = () => {
    setProductoForm({
  nombre: "",
  codigo: "",
  precio: "",
  categoria: "",
  stock: "",
  imagen: "",
  activo: true,
});
    setEditandoProductoId(null);
  };

  const iniciarEdicionProducto = (producto) => {
    setEditandoProductoId(producto.id);
    setProductoForm({
      nombre: producto.nombre || "",
      descripcion: producto.descripcion || "",
      precio: producto.precio ?? "",
      stock: producto.stock ?? "",
      stock_minimo: producto.stock_minimo ?? "",
      categoria: producto.categoria || "",
    });
    setVista("productos");
  };

  const limpiarFormularioAlumno = () => {
    setAlumnoForm({
      cedula: "",
      nombres: "",
      apellidos: "",
      curso: "",
      paralelo: "",
      saldo: "",
    });
    setEditandoAlumnoId(null);
  };

  const limpiarFormularioRecarga = () => {
    setRecargaForm({
      alumno_id: "",
      monto: "",
      metodo_pago: "EFECTIVO",
      numero_comprobante: "",
                  observacion: "",
    });
  };

  const limpiarFiltrosRecargas = () => {
  setRecargasFiltros({
    fecha_inicio: "",
    fecha_fin: "",
    metodo_pago: "todas",
    alumno_id: "",
    texto: "",
  });
};

const exportarRecargasExcel = () => {
  if (!recargasFiltradas.length) {
    alert("No hay recargas para exportar con los filtros actuales.");
    return;
  }

  try {
    // Excel real (.xlsx): cada dato queda en su propia columna.
    const datos = recargasFiltradas.map((r) => ({
      "Fecha y Hora": formatearFechaHora(r.fecha_base),
      "Alumno": r.alumno_nombre || "",
      "Curso": r.curso || "",
      "Paralelo": r.paralelo || "",
      "Monto": Number(r.monto || r.dinero_recargado || 0),
      "Forma de pago": r.tipo_visual || r.metodo_pago || "",
      "No. comprobante": r.numero_comprobante || r.documento_visual || "",
      "Banco": r.banco || "",
      "Operador": r.operador_nombre || r.operador || "",
      "Estado": r.estado_visual || r.estado || "",
      "Observación": r.observacion || "",
    }));

    const worksheet = XLSX.utils.json_to_sheet(datos);

    worksheet["!cols"] = [
      { wch: 22 }, // Fecha y Hora
      { wch: 32 }, // Alumno
      { wch: 18 }, // Curso
      { wch: 14 }, // Paralelo
      { wch: 12 }, // Monto
      { wch: 20 }, // Forma de pago
      { wch: 22 }, // No. comprobante
      { wch: 24 }, // Banco
      { wch: 30 }, // Operador
      { wch: 16 }, // Estado
      { wch: 42 }, // Observación
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Recargas");

    const desde = recargasFiltros.fecha_inicio || "todos";
    const hasta = recargasFiltros.fecha_fin || "todos";

    XLSX.writeFile(
      workbook,
      `recargas_${desde}_${hasta}.xlsx`
    );
  } catch (error) {
    console.error("Error exportando recargas a Excel:", error);
    alert("No se pudo exportar el historial de recargas a Excel.");
  }
};

// ===== STOCK =====

const cargarReporteStock=async(filtrosOpcionales=null)=>{
  try{
    setCargandoReporteStock(true);

    const token=localStorage.getItem("token");
    const institucionId=obtenerInstitucionActivaId();

    if(!token||!institucionId){
      setReporteStock([]);
      return [];
    }

    const filtros=filtrosOpcionales||reporteStockFiltros;
    const params=new URLSearchParams({
      institucion_id:String(Number(institucionId)),
    });

    if(filtros.fecha_inicio)params.set("fecha_inicio",filtros.fecha_inicio);
    if(filtros.fecha_fin)params.set("fecha_fin",filtros.fecha_fin);
    if(filtros.producto_id)params.set("producto_id",String(filtros.producto_id));
    if(filtros.familia)params.set("familia",String(filtros.familia));
    if(filtros.tipo&&filtros.tipo!=="TODOS")params.set("tipo",String(filtros.tipo));
    if(filtros.ubicacion)params.set("ubicacion",String(filtros.ubicacion));

    const res=await fetch(
      `${API_URL}/api/inventario/reporte-movimientos?${params.toString()}&t=${Date.now()}`,
      {
        headers:{Authorization:`Bearer ${token}`},
        cache:"no-store",
      }
    );

    const data=await res.json();

    if(!res.ok){
      throw new Error(data.message||data.error||"No se pudo cargar el reporte de stock");
    }

    const lista=Array.isArray(data)?data:[];
    setReporteStock(lista);
    return lista;
  }catch(error){
    console.error("Error cargando reporte de stock:",error);
    setReporteStock([]);
    alert(error.message||"No se pudo cargar el reporte de stock.");
    return [];
  }finally{
    setCargandoReporteStock(false);
  }
};

const abrirReporteStock=async()=>{
  setMostrarReporteStock(true);
  await cargarReporteStock();
};

const limpiarReporteStock=async()=>{
  const filtros={
    fecha_inicio:"",
    fecha_fin:"",
    producto_id:"",
    familia:"",
    tipo:"TODOS",
    ubicacion:"",
  };

  setReporteStockFiltros(filtros);
  await cargarReporteStock(filtros);
};

const obtenerMovimientoReporteStock=(mov)=>{
  const tipo=String(mov?.tipo||"").trim().toUpperCase();
  const concepto=String(mov?.concepto||"").trim().toUpperCase();
  const referencia=String(mov?.referencia||"").trim().toUpperCase();
  const motivo=String(mov?.motivo||"").trim().toUpperCase();

  if(
    concepto==="VENTA"||
    referencia.startsWith("VENTA-")||
    motivo.startsWith("VENTA #")
  )return "VENTA";

  if(["ENTRADA","INGRESO"].includes(tipo))return "INGRESO";
  if(tipo==="CORTESIA"||concepto==="CORTESIA"||concepto==="EGRESO_CORTESIA")return "CORTESÍA";
  if(tipo==="BAJA"||concepto==="BAJA"||concepto==="EGRESO_BAJA")return "BAJA";
  if(tipo==="TRANSFERENCIA_ENTRADA")return "TRANSFERENCIA ENTRADA";
  if(tipo==="TRANSFERENCIA_SALIDA")return "TRANSFERENCIA SALIDA";
  if(tipo==="AJUSTE")return "AJUSTE";
  if(tipo==="SALIDA")return "SALIDA";

  return String(mov?.tipo_visual||mov?.tipo||"MOVIMIENTO").toUpperCase();
};

const formatearFechaReporteStock=(valor)=>{
  if(!valor)return "-";
  const fecha=new Date(valor);
  if(Number.isNaN(fecha.getTime()))return "-";
  return new Intl.DateTimeFormat("es-EC",{
    timeZone:"America/Guayaquil",
    day:"2-digit",
    month:"2-digit",
    year:"2-digit",
  }).format(fecha);
};

// Hora del movimiento de stock en Ecuador (HH:mm:ss), sin modificar el registro.
const formatearHoraReporteStock=(valor)=>{
  if(!valor)return "-";
  const fecha=new Date(valor);
  if(Number.isNaN(fecha.getTime()))return "-";
  return new Intl.DateTimeFormat("es-EC",{
    timeZone:"America/Guayaquil",
    hour:"2-digit",
    minute:"2-digit",
    second:"2-digit",
    hour12:false,
  }).format(fecha);
};

const exportarReporteStockExcel=()=>{
  if(!reporteStock.length){
    alert("No hay movimientos de stock para exportar.");
    return;
  }

  const datos=reporteStock.map((mov)=>({
    "Fecha":formatearFechaReporteStock(mov.fecha),
    "Hora":formatearHoraReporteStock(mov.fecha),
    "Usuario":mov.usuario_nombre||"Sistema",
    "Producto":mov.producto_nombre||"Producto",
    "Saldo de inicio":mov.stock_anterior==null?"":Number(mov.stock_anterior),
    "Movimiento":obtenerMovimientoReporteStock(mov),
    "Cantidad":Number(mov.cantidad||0),
    "Saldo final":mov.stock_nuevo==null?"":Number(mov.stock_nuevo),
  }));

  const worksheet=XLSX.utils.json_to_sheet(datos);
  worksheet["!cols"]=[
    {wch:12},
    {wch:12},
    {wch:30},
    {wch:32},
    {wch:16},
    {wch:24},
    {wch:12},
    {wch:16},
  ];

  const workbook=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook,worksheet,"Movimientos Stock");
  XLSX.writeFile(workbook,"reporte_movimientos_stock.xlsx");
};

const exportarReporteStockPdf=()=>{
  if(!reporteStock.length){
    alert("No hay movimientos de stock para exportar.");
    return;
  }

  const escaparPdf=(valor)=>
    String(valor??"")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g,"")
      .replace(/[^\x20-\x7E]/g,"")
      .replace(/[()\\]/g,(m)=>`\\${m}`);

  const cortar=(valor,maximo)=>
    String(valor??"")
      .replace(/\s+/g," ")
      .trim()
      .slice(0,maximo);

  const fechaReporte=new Date().toLocaleString("es-EC");
  const filtrosTexto=[
    reporteStockFiltros.fecha_inicio?`Desde: ${reporteStockFiltros.fecha_inicio}`:"",
    reporteStockFiltros.fecha_fin?`Hasta: ${reporteStockFiltros.fecha_fin}`:"",
    reporteStockFiltros.familia?`Familia: ${reporteStockFiltros.familia}`:"",
    reporteStockFiltros.tipo?`Tipo: ${reporteStockFiltros.tipo}`:"",
    reporteStockFiltros.ubicacion?`Ubicacion: ${reporteStockFiltros.ubicacion}`:"",
  ].filter(Boolean).join(" | ")||"Sin filtros";

  const lineas=[
    "POS NUBE - REPORTE MOVIMIENTOS DE STOCK",
    `Institucion: ${institucionActiva?.nombre||"POS NUBE"}`,
    `Generado: ${fechaReporte}`,
    `Filtros: ${filtrosTexto}`,
    `Total movimientos: ${reporteStock.length}`,
    "------------------------------------------------------------------------------------------------------------",
    "Fecha      Usuario                  Producto                 Inicio  Movimiento                 Cant  Final",
    "------------------------------------------------------------------------------------------------------------",
  ];

  reporteStock.forEach((mov)=>{
    lineas.push(
      [
        cortar(formatearFechaReporteStock(mov.fecha),10).padEnd(10," "),
        cortar(mov.usuario_nombre||"Sistema",24).padEnd(24," "),
        cortar(mov.producto_nombre||"Producto",24).padEnd(24," "),
        String(mov.stock_anterior==null?"-":Number(mov.stock_anterior)).padStart(6," "),
        cortar(obtenerMovimientoReporteStock(mov),24).padEnd(24," "),
        String(Number(mov.cantidad||0)).padStart(5," "),
        String(mov.stock_nuevo==null?"-":Number(mov.stock_nuevo)).padStart(6," "),
      ].join(" ")
    );
  });

  lineas.push("------------------------------------------------------------------------------------------------------------");

  const pageWidth=612;
  const pageHeight=792;
  const marginLeft=36;
  const startY=748;
  const lineHeight=12;
  const linesPerPage=58;
  const paginas=[];

  for(let i=0;i<lineas.length;i+=linesPerPage){
    paginas.push(lineas.slice(i,i+linesPerPage));
  }

  const objetos=[];
  const agregarObjeto=(contenido)=>{
    objetos.push(contenido);
    return objetos.length;
  };

  const fontObj=agregarObjeto("<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>");
  const pageRefs=[];

  paginas.forEach((lineasPagina,indice)=>{
    let stream="BT\n/F1 8 Tf\n";
    let y=startY;

    lineasPagina.forEach((linea)=>{
      stream+=`1 0 0 1 ${marginLeft} ${y} Tm (${escaparPdf(linea)}) Tj\n`;
      // Tm fija la posición absoluta de cada línea para que todas se vean en la página.
      y-=lineHeight;
    });

    stream+="ET";
    const streamObj=agregarObjeto(
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`
    );

    const pageObj=agregarObjeto(
      `<< /Type /Page /Parent 0 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] `+
      `/Resources << /Font << /F1 ${fontObj} 0 R >> >> /Contents ${streamObj} 0 R >>`
    );

    pageRefs.push(pageObj);
  });

  const pagesObj=agregarObjeto(
    `<< /Type /Pages /Kids [${pageRefs.map((n)=>`${n} 0 R`).join(" ")}] /Count ${pageRefs.length} >>`
  );

  pageRefs.forEach((pageObj)=>{
    objetos[pageObj-1]=objetos[pageObj-1].replace("/Parent 0 0 R",`/Parent ${pagesObj} 0 R`);
  });

  const catalogObj=agregarObjeto(`<< /Type /Catalog /Pages ${pagesObj} 0 R >>`);

  let pdf="%PDF-1.4\n";
  const offsets=[0];

  objetos.forEach((obj,index)=>{
    offsets.push(pdf.length);
    pdf+=`${index+1} 0 obj\n${obj}\nendobj\n`;
  });

  const xrefOffset=pdf.length;
  pdf+=`xref\n0 ${objetos.length+1}\n`;
  pdf+="0000000000 65535 f \n";
  offsets.slice(1).forEach((offset)=>{
    pdf+=`${String(offset).padStart(10,"0")} 00000 n \n`;
  });
  pdf+=
    `trailer\n<< /Size ${objetos.length+1} /Root ${catalogObj} 0 R >>\n`+
    `startxref\n${xrefOffset}\n%%EOF`;

  const blob=new Blob([pdf],{type:"application/pdf"});
  const url=window.URL.createObjectURL(blob);
  const enlace=document.createElement("a");
  enlace.href=url;
  enlace.download="reporte_movimientos_stock.pdf";
  document.body.appendChild(enlace);
  enlace.click();
  document.body.removeChild(enlace);
  window.URL.revokeObjectURL(url);
};

const exportarStockExcel = () => {
  try {
    const encabezados = ["Nombre", "Código", "Precio", "Categoría", "Stock actual"];

    const filas = productos.map((p) => [
      p.nombre || "",
      p.codigo || "",
      Number(p.precio || 0),
      p.categoria || "",
      Number(p.stock || 0),
    ]);

    const hoja = XLSX.utils.aoa_to_sheet([encabezados, ...filas]);

    hoja["!cols"] = [
      { wch: 34 },
      { wch: 18 },
      { wch: 12 },
      { wch: 24 },
      { wch: 14 },
    ];

    for (let fila = 2; fila <= filas.length + 1; fila += 1) {
      const celdaPrecio = hoja[`C${fila}`];
      if (celdaPrecio) celdaPrecio.z = "0.0000";
    }

    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, hoja, "Existencias");
    XLSX.writeFile(libro, "existencias_stock.xlsx");
  } catch (error) {
    console.error("Error al exportar stock:", error);
    alert("No se pudo exportar el stock.");
  }
};

// exportar stock xlsx
const abrirImportadorStock = () => {
  if (inputImportarStockRef.current) {
    inputImportarStockRef.current.click();
  }
};

const importarStockArchivo = (event) => {
  const archivo = event.target.files?.[0];
  if (!archivo) return;

  const extension = archivo.name.split(".").pop()?.toLowerCase();

  const normalizarTexto = (valor) =>
    String(valor ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");

  const aliasesProducto = {
    nombre: [
      "nombre",
      "producto",
      "nombre_producto",
      "descripcion_producto",
      "articulo",
      "item",
      "nombre_articulo",
    ],
    codigo: [
      "codigo",
      "codigo_producto",
      "codigo_barras",
      "codigo_de_barras",
      "cod_barras",
      "barcode",
      "sku",
      "referencia",
    ],
    precio: [
      "precio",
      "precio_venta",
      "precio_venta_final",
      "precio_final",
      "precio_publico",
      "pvp",
      "valor_venta",
      "precio_unitario",
      "venta",
    ],
    categoria: [
      "categoria",
      "categoria_producto",
      "familia",
      "grupo",
      "linea",
      "tipo",
      "clase",
    ],
    stock: [
      "stock",
      "stock_actual",
      "stock_real",
      "nuevo_stock",
      "existencia",
      "existencias",
      "cantidad_stock",
      "inventario",
      "saldo_stock",
    ],
    descripcion: [
      "descripcion",
      "detalle",
      "observacion",
      "descripcion_larga",
      "detalle_producto",
    ],
    stock_minimo: [
      "stock_minimo",
      "minimo",
      "stock_min",
      "existencia_minima",
    ],
  };

  const buscarIndice = (encabezados, aliases) => {
    const normalizados = aliases.map(normalizarTexto);
    return encabezados.findIndex((h) => normalizados.includes(h));
  };

  const numeroFlexible = (valor, fallback = 0) => {
    if (valor === null || valor === undefined || String(valor).trim() === "") {
      return fallback;
    }

    const original = String(valor).trim();
    const mayuscula = original.toUpperCase();

    if (["SI", "SÍ", "YES", "TRUE", "ACTIVO", "ACTIVA"].includes(mayuscula)) {
      return fallback;
    }

    if (["NO", "FALSE", "INACTIVO", "INACTIVA"].includes(mayuscula)) {
      return fallback;
    }

    let limpio = original
      .replace(/\s/g, "")
      .replace(/\$/g, "")
      .replace(/[^\d,.\-]/g, "");

    if (!limpio) return fallback;

    const ultimaComa = limpio.lastIndexOf(",");
    const ultimoPunto = limpio.lastIndexOf(".");

    if (ultimaComa > ultimoPunto) {
      limpio = limpio.replace(/\./g, "").replace(",", ".");
    } else if (ultimoPunto > ultimaComa && ultimaComa >= 0) {
      limpio = limpio.replace(/,/g, "");
    } else {
      limpio = limpio.replace(",", ".");
    }

    const numero = Number(limpio);
    return Number.isFinite(numero) ? numero : fallback;
  };

  const procesarFilasImportadas = async (filasCrudas) => {
    if (!Array.isArray(filasCrudas) || filasCrudas.length < 2) {
      alert("El archivo no tiene datos para importar.");
      return;
    }

    // Busca automáticamente la fila de encabezados dentro de las primeras 20 filas.
    // Así una matriz puede tener títulos o filas informativas antes de los datos.
    let indiceEncabezado = 0;
    let encabezados = [];
    let mejorPuntaje = -1;

    const maxFilasBusqueda = Math.min(filasCrudas.length, 20);

    for (let i = 0; i < maxFilasBusqueda; i += 1) {
      const candidatos = (filasCrudas[i] || []).map(normalizarTexto);
      const puntaje = Object.values(aliasesProducto).reduce(
        (total, aliases) =>
          total +
          (buscarIndice(candidatos, aliases) >= 0 ? 1 : 0),
        0
      );

      if (puntaje > mejorPuntaje) {
        mejorPuntaje = puntaje;
        indiceEncabezado = i;
        encabezados = candidatos;
      }
    }

    const idxNombre = buscarIndice(encabezados, aliasesProducto.nombre);
    const idxCodigo = buscarIndice(encabezados, aliasesProducto.codigo);
    const idxPrecio = buscarIndice(encabezados, aliasesProducto.precio);
    const idxCategoria = buscarIndice(encabezados, aliasesProducto.categoria);
    const idxStock = buscarIndice(encabezados, aliasesProducto.stock);
    const idxDescripcion = buscarIndice(encabezados, aliasesProducto.descripcion);
    const idxStockMinimo = buscarIndice(encabezados, aliasesProducto.stock_minimo);

    // Para permitir matrices con muchas columnas diferentes,
    // solo NOMBRE/PRODUCTO es indispensable.
    if (idxNombre === -1) {
      alert(
        "No se encontró una columna de producto. Puede llamarse Nombre, Producto, Nombre producto, Artículo o Item. Las demás columnas adicionales se omiten automáticamente."
      );
      return;
    }

    const filasValidas = filasCrudas
      .slice(indiceEncabezado + 1)
      .map((cols) => {
        const nombre = String(cols?.[idxNombre] ?? "").trim();
        if (!nombre) return null;

        const codigo =
          idxCodigo >= 0 ? String(cols?.[idxCodigo] ?? "").trim() : "";

        const precio =
          idxPrecio >= 0 ? numeroFlexible(cols?.[idxPrecio], 0) : 0;

        const categoria =
          idxCategoria >= 0
            ? String(cols?.[idxCategoria] ?? "").trim() || "SIN CATEGORIA"
            : "SIN CATEGORIA";

        // Si Stock trae SI/NO o no existe, se importa en 0.
        const stock =
          idxStock >= 0 ? numeroFlexible(cols?.[idxStock], 0) : 0;

        const descripcion =
          idxDescripcion >= 0
            ? String(cols?.[idxDescripcion] ?? "").trim()
            : "";

        const stock_minimo =
          idxStockMinimo >= 0
            ? numeroFlexible(cols?.[idxStockMinimo], 0)
            : 0;

        return {
          nombre,
          codigo,
          precio,
          categoria,
          stock,
          descripcion,
          stock_minimo,
        };
      })
      .filter(Boolean);

    if (!filasValidas.length) {
      alert("No hay filas válidas para importar.");
      return;
    }

    const token = localStorage.getItem("token");
    const institucionId = obtenerInstitucionActivaId();

    if (!token || !institucionId) {
      alert("Tu sesión no es válida. Vuelve a iniciar sesión.");
      return;
    }

    // Solo los roles operativos trabajan ligados a una jornada.
    // POS NUBE SIN JORNADAS:
    // La importación de Stock depende del rol/permisos, no de una jornada abierta.
    const rolImportacion = normalizarRol(usuario?.rol);
    const requiereJornadaImportacion = false;

    const normalizar = (valor) =>
      String(valor || "")
        .trim()
        .toLowerCase();

    const productosActuales = Array.isArray(productos) ? [...productos] : [];

    let actualizados = 0;
    let nuevos = 0;
    let errores = 0;
    const detalleErrores = [];

    for (const fila of filasValidas) {
      const existente = productosActuales.find((producto) => {
        const mismoCodigo =
          fila.codigo &&
          normalizar(producto.codigo) === normalizar(fila.codigo);

        const mismoNombre =
          normalizar(producto.nombre) === normalizar(fila.nombre);

        return mismoCodigo || mismoNombre;
      });

      try {
        const payload = {
          institucion_id: Number(institucionId),

          // ENCARGADO_LOCAL / CAJERO envían su jornada.
          // ADMIN / SUPER_ADMIN administran sin jornada y eligen ubicación.
          ...(existente
            ? {}
            : {
                ...(requiereJornadaImportacion
                  ? { jornada_id: Number(jornadaActiva?.id || 0) }
                  : {}),
                ubicacion_inicial:
                  jornadaActiva?.punto_nombre ||
                  (
                    ["ADMIN","SUPER_ADMIN"].includes(rolImportacion)
                      ? (
                          (puntosOperacion || []).find(
                            (p) =>
                              p?.activo !== false &&
                              normalizarUbicacionFrontend(
                                p?.nombre,
                                Number(institucionId)
                              ) ===
                                normalizarUbicacionFrontend(
                                  puntoInventarioSeleccionado,
                                  Number(institucionId)
                                )
                          )?.nombre ||
                          (puntosOperacion || []).find((p) => p?.activo !== false)?.nombre ||
                          puntoInventarioSeleccionado ||
                          "PRINCIPAL"
                        )
                      : (puntoInventarioSeleccionado || "PRINCIPAL")
                  ),
                concepto_inicial: "COMPRA",
                observacion_inicial: "Producto creado mediante importación masiva",
              }),

          nombre: fila.nombre,
          codigo: fila.codigo || existente?.codigo || "",
          descripcion:
            fila.descripcion || existente?.descripcion || "",
          precio: Number(fila.precio || 0),
          stock: Number(fila.stock || 0),
          ...(existente ? { stock_base: Number(existente.stock || 0) } : {}),
          stock_minimo:
            Number(fila.stock_minimo || existente?.stock_minimo || 0),
          categoria:
            fila.categoria || existente?.categoria || "SIN CATEGORIA",
          activo: existente ? existente.activo !== false : true,
        };

        const res = await fetch(
          existente
            ? `${API_URL}/api/productos/${existente.id}`
            : `${API_URL}/api/productos`,
          {
            method: existente ? "PUT" : "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(payload),
          }
        );

        let data = null;
        try {
          data = await res.json();
        } catch {
          data = null;
        }

        if (!res.ok) {
          throw new Error(
            data?.error ||
              data?.message ||
              `Error ${existente ? "actualizando" : "creando"} ${fila.nombre}`
          );
        }

        if (existente) {
          const idx = productosActuales.findIndex(
            (p) => Number(p.id) === Number(existente.id)
          );
          if (idx >= 0) productosActuales[idx] = data || { ...existente, ...payload };
          actualizados += 1;
        } else {
          productosActuales.push(data || payload);
          nuevos += 1;
        }
      } catch (error) {
        console.error("Error importando producto:", fila.nombre, error);
        errores += 1;
        detalleErrores.push(`${fila.nombre}: ${error.message}`);
      }
    }

    setProductos(productosActuales);
    setStockEditado((prev) => {
      const copia = { ...prev };
      productosActuales.forEach((p) => {
        if (p?.id != null) copia[p.id] = String(p.stock ?? 0);
      });
      return copia;
    });

    alert(
      `Importación completada.\n\nProductos actualizados: ${actualizados}\nProductos nuevos: ${nuevos}\nErrores: ${errores}` +
        (detalleErrores.length
          ? `\n\nPrimeros errores:\n${detalleErrores.slice(0, 8).join("\n")}`
          : "")
    );
  };

  const parsearCSVTexto = (texto) => {
    const lineas = texto
      .split(/\r?\n/)
      .map((linea) => linea.trim())
      .filter(Boolean);

    const separarLineaCSV = (linea) => {
      const resultado = [];
      let actual = "";
      let dentroDeComillas = false;

      // Detecta coma, punto y coma o tabulador.
      const cantidadComas = (linea.match(/,/g) || []).length;
      const cantidadPuntoComa = (linea.match(/;/g) || []).length;
      const cantidadTabs = (linea.match(/\t/g) || []).length;
      const separador =
        cantidadTabs > cantidadComas && cantidadTabs > cantidadPuntoComa
          ? "\t"
          : cantidadPuntoComa > cantidadComas
          ? ";"
          : ",";

      for (let i = 0; i < linea.length; i += 1) {
        const char = linea[i];
        const siguiente = linea[i + 1];

        if (char === '"') {
          if (dentroDeComillas && siguiente === '"') {
            actual += '"';
            i += 1;
          } else {
            dentroDeComillas = !dentroDeComillas;
          }
        } else if (char === separador && !dentroDeComillas) {
          resultado.push(actual.trim());
          actual = "";
        } else {
          actual += char;
        }
      }

      resultado.push(actual.trim());

      return resultado.map((valor) =>
        String(valor || "").replace(/^"|"$/g, "").trim()
      );
    };

    return lineas.map(separarLineaCSV);
  };

  try {
    if (extension === "csv" || extension === "txt") {
      const reader = new FileReader();

      reader.onload = async (e) => {
        try {
          const texto = String(e.target?.result || "");
          const filasCSV = parsearCSVTexto(texto);
          await procesarFilasImportadas(filasCSV);
        } catch (error) {
          console.error("Error importando CSV/TXT:", error);
          alert("No se pudo importar el archivo.");
        } finally {
          event.target.value = "";
        }
      };

      reader.onerror = () => {
        alert("No se pudo leer el archivo.");
        event.target.value = "";
      };

      reader.readAsText(archivo);
      return;
    }

    if (extension === "xlsx" || extension === "xls") {
      const reader = new FileReader();

      reader.onload = async (e) => {
        try {
          const data = e.target?.result;
          const workbook = XLSX.read(data, { type: "array" });
          const primeraHoja = workbook.SheetNames[0];

          if (!primeraHoja) {
            alert("El archivo Excel no contiene hojas.");
            return;
          }

          const worksheet = workbook.Sheets[primeraHoja];
          const filasExcel = XLSX.utils.sheet_to_json(worksheet, {
            header: 1,
            defval: "",
            raw: false,
          });

          await procesarFilasImportadas(filasExcel);
        } catch (error) {
          console.error("Error importando Excel:", error);
          alert("No se pudo importar el archivo Excel.");
        } finally {
          event.target.value = "";
        }
      };

      reader.onerror = () => {
        alert("No se pudo leer el archivo Excel.");
        event.target.value = "";
      };

      reader.readAsArrayBuffer(archivo);
      return;
    }

    alert("Formato no soportado. Usa CSV, TXT, XLSX o XLS.");
  } catch (error) {
    console.error("Error importando stock:", error);
    alert("No se pudo importar el archivo.");
  }

  event.target.value = "";
};

const registrarMovimientoKardex = async ({
  productoId,
  tipo,
  cantidad,
  motivo,
  stockAnterior,
  stockNuevo,
  ubicacion = "PRINCIPAL",
  referencia = null,
  monto = 0,
}) => {
  try {
    const token = localStorage.getItem("token");
    const institucionId = obtenerInstitucionActivaId();
    if (!token || !institucionId || !productoId) return;

    const res = await fetch(`${API_URL}/api/kardex/movimientos`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        institucion_id: Number(institucionId),
        producto_id: Number(productoId),
        tipo,
        cantidad: Math.abs(Number(cantidad || 0)),
        motivo,
        ubicacion,
        stock_anterior: stockAnterior,
        stock_nuevo: stockNuevo,
        referencia,
        monto: Number(monto || 0),
      }),
    });

    if (!res.ok) {
      const detalle = await res.text();
      console.warn("No se pudo registrar movimiento Kardex:", detalle);
    }
  } catch (error) {
    console.warn("Error registrando movimiento Kardex:", error);
  }
};

const cargarExistenciasInventario = async ({
  reintento = true,
  ubicacionForzada = null,
} = {}) => {
  try {
    const token = localStorage.getItem("token");
    const institucionId = obtenerInstitucionActivaId();

    if (!token || !institucionId) {
      setExistenciasInventario([]);
      setPuntosInventario(["PRINCIPAL"]);
      return false;
    }

    const controlador = new AbortController();
    const timeout = window.setTimeout(() => controlador.abort(), 15000);

    let res;

    try {
      res = await fetch(
        `${API_URL}/api/inventario/estado?institucion_id=${institucionId}&t=${Date.now()}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          cache: "no-store",
          signal: controlador.signal,
        }
      );
    } finally {
      window.clearTimeout(timeout);
    }

    let data = {};
    try {
      data = await res.json();
    } catch {
      data = {};
    }

    if (!res.ok) {
      throw new Error(
        data.message ||
          data.error ||
          `No se pudo cargar inventario. Código ${res.status}`
      );
    }

    const listaProductos = Array.isArray(data.productos)
      ? data.productos
      : [];

    const listaExistencias = Array.isArray(data.existencias)
      ? data.existencias.map((item) => ({
          ...item,
          ubicacion: normalizarUbicacionFrontend(
            item?.ubicacion,
            institucionId
          ),
        }))
      : [];

    const puntosRecibidos = Array.isArray(data.puntos)
      ? data.puntos
          .map((p) => normalizarUbicacionFrontend(p, institucionId))
          .filter(Boolean)
      : [];

    if (institucionId === 1) {
      // MARISTA: el único punto operativo de inventario/venta es BAR.
      puntosRecibidos.splice(0, puntosRecibidos.length, "BAR");
    } else if (institucionId === 3) {
      // FEUE: el único punto operativo de inventario/venta es BAR.
      puntosRecibidos.splice(0, puntosRecibidos.length, "BAR");
    } else if (institucionId === 2) {
      // Pensionado: nunca introducir la ubicación virtual PRINCIPAL.
      const operativos = [...new Set(puntosRecibidos.filter((p) =>
        ["BAR PRINCIPAL", "KIOSKO"].includes(p)
      ))];
      puntosRecibidos.splice(0, puntosRecibidos.length,
        "BAR PRINCIPAL", "KIOSKO");
      setStockUbicacionConsulta((actual) =>
        operativos.includes(actual) ? actual : "KIOSKO"
      );
    } else if (!puntosRecibidos.includes("PRINCIPAL")) {
      puntosRecibidos.unshift("PRINCIPAL");
    }

    const puntosUnicos = [...new Set(puntosRecibidos)];

    // La pantalla Stock ya no depende de que otra petición de productos
    // termine antes. Todo viene de la misma consulta a PostgreSQL/Render.
    setProductos(listaProductos);
    setExistenciasInventario(listaExistencias);
    setPuntosInventario(puntosUnicos);

    setPuntoInventarioSeleccionado((actual) => {
      const actualNormalizado = normalizarUbicacionFrontend(
        actual,
        institucionId
      );
      return puntosUnicos.includes(actualNormalizado)
        ? actualNormalizado
        : (
            institucionId === 1
              ? "BAR"
              : institucionId === 2
              ? "BAR PRINCIPAL"
              : institucionId === 3
              ? "BAR"
              : (puntosUnicos[0] || "PRINCIPAL")
          );
    });

    setLocalNuevaOrden((actual) => {
      const puntoOperativoForzado = normalizarUbicacionFrontend(
        ubicacionForzada || "",
        institucionId
      );
      const actualNormalizado = normalizarUbicacionFrontend(
        actual,
        institucionId
      );
      const recomendada = normalizarUbicacionFrontend(
        data?.ubicacion_recomendada || "",
        institucionId
      );

      // POS NUBE SIN JORNADAS:
      // si el flujo envió una ubicación explícita, esa ubicación manda.
      if (
        ubicacionForzada &&
        puntosUnicos.includes(puntoOperativoForzado)
      ) {
        return puntoOperativoForzado;
      }

      // Si la ubicación actual sigue siendo válida, se conserva.
      // Si no, usamos la ubicación real recomendada por el backend.
      const stockTotalUbicacion = (ubicacion) =>
        listaExistencias
          .filter(
            (fila) =>
              normalizarUbicacionFrontend(fila?.ubicacion, institucionId) ===
              normalizarUbicacionFrontend(ubicacion, institucionId)
          )
          .reduce((total, fila) => total + Math.max(0, Number(fila?.stock || 0)), 0);

      const actualTieneStock = stockTotalUbicacion(actualNormalizado) > 0;
      const recomendadaTieneStock = stockTotalUbicacion(recomendada) > 0;

      if (actualTieneStock && puntosUnicos.includes(actualNormalizado)) {
        return actualNormalizado;
      }

      if (recomendadaTieneStock && puntosUnicos.includes(recomendada)) {
        return recomendada;
      }

      if (puntosUnicos.includes(actualNormalizado)) {
        return actualNormalizado;
      }

      return puntosUnicos[0] || "PRINCIPAL";
    });

    return true;
  } catch (error) {
    console.error("Error cargando inventario completo:", error);

    // Una iMin puede recuperar conexión unos instantes después de abrir la
    // aplicación. Hacemos un único reintento automático.
    if (reintento) {
      await new Promise((resolve) => window.setTimeout(resolve, 1200));
      return cargarExistenciasInventario({
        reintento: false,
        ubicacionForzada,
      });
    }

    return false;
  }
};

const existenciasDeProducto = (productoId) =>
  existenciasInventario.filter(
    (item) => Number(item.producto_id) === Number(productoId)
  );

const stockProductoEnPunto = (productoId, ubicacion) => {
  const institucionId = obtenerInstitucionActivaId();
  const punto = normalizarUbicacionFrontend(ubicacion, institucionId);

  const filasProducto = existenciasInventario.filter(
    (item) => Number(item.producto_id) === Number(productoId)
  );

  const filasPunto = filasProducto.filter(
    (item) =>
      normalizarUbicacionFrontend(item?.ubicacion, institucionId) === punto
  );

  // 1) El backend entrega UNA existencia canónica por producto + ubicación.
  // Si por caché llegaran filas repetidas, no las sumamos: eso mezclaría
  // saldos históricos y mostraría un stock mayor al físico.
  const filaPunto = [...filasPunto].sort((a,b)=>
    String(b?.updated_at||"").localeCompare(String(a?.updated_at||""))
  )[0];

  const stockPunto = Number(filaPunto?.stock || 0);

  if (stockPunto > 0) {
    return stockPunto;
  }

  // 2) Compatibilidad legacy segura para PRINCIPAL.
  // Muchos productos antiguos quedaron con una fila de existencia en 0,
  // pero productos.stock todavía conserva el stock real. La condición clave
  // es que TODAS las existencias por punto estén en 0. Si hay stock positivo
  // en BAR/KIOSKO/u otro punto, no inventamos stock adicional en PRINCIPAL.
  if (punto === "PRINCIPAL") {
    const totalRealPorPuntos = filasProducto.reduce(
      (total, fila) => total + Number(fila?.stock || 0),
      0
    );

    if (totalRealPorPuntos <= 0) {
      const producto = productos.find(
        (p) => Number(p.id) === Number(productoId)
      );

      const stockLegacy = Number(producto?.stock || 0);
      if (stockLegacy > 0) return stockLegacy;
    }
  }

  return 0;
};

// Los paquetes de almuerzo son cupos generales de alimentación y no stock físico
// de un bar específico. Si el punto de venta no tiene cupos propios, pueden consumir
// el cupo registrado en PRINCIPAL sin mezclar el resto de productos entre locales.
const esPaqueteAlmuerzo = (producto) =>
  normalizarTexto(producto?.nombre || "").startsWith("PAQUETE ALMUERZO");

const ubicacionStockVentaProducto = (producto, ubicacionVenta) => {
  const ubicacion = normalizarUbicacionFrontend(
    ubicacionVenta,
    obtenerInstitucionActivaId()
  );
  const stockLocal = Number(stockProductoEnPunto(producto?.id, ubicacion) || 0);

  if (stockLocal > 0) return ubicacion;

  if (esPaqueteAlmuerzo(producto)) {
    const stockPrincipal = Number(stockProductoEnPunto(producto?.id, "PRINCIPAL") || 0);
    if (stockPrincipal > 0) return "PRINCIPAL";
  }

  return ubicacion;
};

const stockDisponibleVentaProducto = (producto, ubicacionVenta) =>
  Number(
    stockProductoEnPunto(
      producto?.id,
      ubicacionStockVentaProducto(producto, ubicacionVenta)
    ) || 0
  );

const resumenStockPorPuntos = (producto) => {
  const filas = existenciasDeProducto(producto.id);
  if (!filas.length) return `PRINCIPAL: ${Number(producto.stock || 0)}`;

  const detalle = filas
    .filter((fila) => Number(fila.stock || 0) !== 0 || fila.ubicacion === "PRINCIPAL")
    .map((fila) => `${fila.ubicacion}: ${Number(fila.stock || 0)}`)
    .join(" | ");

  return `${detalle || "PRINCIPAL: 0"} | TOTAL: ${Number(producto.stock || 0)}`;
};

const guardarStockProducto = async (producto) => {
  const nuevoValor = stockEditado[producto.id];

  if (nuevoValor === undefined || nuevoValor === null || nuevoValor === "") {
    alert("Ingresa un valor en Nuevo stock.");
    return;
  }

  const stockNumero = Number(nuevoValor);

  if (!Number.isInteger(stockNumero) || stockNumero < 0) {
    alert("El stock debe ser un número entero mayor o igual a 0.");
    return;
  }

  const observacion = window.prompt(
    `Observación del ajuste para ${producto.nombre} en ${puntoInventarioSeleccionado}:`,
    "Conteo físico / ajuste manual"
  );

  if (observacion === null) return;

  try {
    const token = localStorage.getItem("token");
    const institucionId = obtenerInstitucionActivaId();

    const res = await fetch(`${API_URL}/api/inventario/ajuste`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        institucion_id:Number(institucionId),
        jornada_id:null,
        producto_id:Number(producto.id),
        ubicacion:puntoInventarioSeleccionado,
        stock_nuevo: stockNumero,
        observacion: String(observacion || "").trim() || "Ajuste manual",
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || data.error || "No se pudo ajustar el stock.");
    }

    setStockEditado((prev) => ({
      ...prev,
      [producto.id]: String(stockNumero),
    }));

    await Promise.all([cargarProductos(), cargarExistenciasInventario()]);
    alert(
      `${producto.nombre}: stock de ${puntoInventarioSeleccionado} actualizado a ${stockNumero}.`
    );
  } catch (error) {
    console.error("Error ajustando stock:", error);
    alert(error.message || "No se pudo actualizar el stock.");
  }
};



// Encerado restringido a KIOSKO de Pensionado. No usa endpoints globales.
const encerarKioskoSeguro = async ({ todos = false, ids = [] } = {}) => {
  if (!['ADMIN','SUPER_ADMIN'].includes(rolActual) ||
      Number(obtenerInstitucionActivaId()) !== 2 ||
      stockUbicacionConsulta !== 'KIOSKO' || encerandoPuntoSeguro) return;
  const lista = [...new Set(ids.map(Number))].filter(id => Number.isInteger(id) && id > 0);
  if (!todos && !lista.length) return alert('Selecciona productos del KIOSKO.');
  const cantidad = todos ? 'TODOS los productos con existencias en KIOSKO' : `${lista.length} producto(s) seleccionado(s)`;
  if (!window.confirm(`¿ENCERAR ${cantidad}?\n\nBAR PRINCIPAL no debe cambiar. Se registrará cada ajuste en Kardex.`)) return;
  const confirmacion = window.prompt('Escribe exactamente ENCERAR KIOSKO para confirmar:');
  if (confirmacion !== 'ENCERAR KIOSKO') return;
  const observacion = window.prompt('Motivo obligatorio para auditoría (mínimo 10 caracteres):',
    'Conteo físico e inicio de inventario del KIOSKO');
  if (!observacion || observacion.trim().length < 10) return alert('Operación cancelada: falta motivo.');
  setEncerandoPuntoSeguro(true);
  try {
    const res = await fetch(`${API_URL}/api/inventario/encerar-punto-seguro`, {
      method:'POST', headers:{'Content-Type':'application/json',Authorization:`Bearer ${localStorage.getItem('token') || ''}`},
      body:JSON.stringify({institucion_id:2,ubicacion:'KIOSKO',todos,...(todos?{}:{ids:lista}),
        confirmacion,observacion:observacion.trim()})
    });
    const resultado = await res.json().catch(()=>({}));
    if (!res.ok || resultado.verificado !== true) throw new Error(resultado.message || 'No se pudo verificar el ajuste.');
    setProductosStockSeleccionadosBorrar([]);
    await Promise.all([cargarProductos(),cargarExistenciasInventario()]);
    alert(`KIOSKO verificado. ${resultado.movimientos_registrados} movimiento(s) auditado(s).\n` +
      `BAR PRINCIPAL no fue incluido. Referencia: ${resultado.referencia}`);
  } catch(e) {
    alert(e.message || 'Error en la operación. Revisa Kardex antes de volver a intentarlo.');
  } finally { setEncerandoPuntoSeguro(false); }
};

const encerarStockProductoAdmin = async (producto) => {
  if (!["ADMIN","SUPER_ADMIN"].includes(rolActual)) {
    alert("Solo ADMIN puede encerar existencias desde esta pantalla.");
    return;
  }

  const existenciasProducto = existenciasInventario.filter(
    (e) => Number(e.producto_id) === Number(producto?.id)
  );
  const totalActual = existenciasProducto.reduce(
    (s, e) => s + Number(e.stock || 0),
    0
  );
  const detalle = existenciasProducto.length
    ? existenciasProducto
        .filter((e) => Number(e.stock || 0) !== 0)
        .map((e) => `${e.ubicacion}: ${Number(e.stock || 0)}`)
        .join(" | ")
    : `TOTAL: ${totalActual}`;

  const confirmar = window.confirm(
    `¿ENCERAR el stock de ${producto.nombre}?\n\n` +
    `${detalle}\n\n` +
    `El stock total quedará en 0. El ajuste quedará registrado en movimientos de inventario.`
  );

  if (!confirmar) return;

  try {
    const token = localStorage.getItem("token");
    const institucionId = obtenerInstitucionActivaId();

    const res = await fetch(`${API_URL}/api/inventario/encerar-producto`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        institucion_id: Number(institucionId),
        producto_id: Number(producto.id),
        observacion: "Encerado manual de stock desde Existencias actuales",
      }),
    });

    const data = await res.json();

    if (!res.ok) {
      throw new Error(
        data.message || data.error || "No se pudo encerar el stock."
      );
    }

    await Promise.all([cargarProductos(), cargarExistenciasInventario()]);
    alert(`${producto.nombre}: stock actualizado correctamente a 0.`);
  } catch (error) {
    console.error("Error encerando stock:", error);
    alert(error.message || "No se pudo encerar el stock.");
  }
};


const encerarStockSeleccionadosAdmin = async () => {
  if (!["ADMIN","SUPER_ADMIN"].includes(rolActual)) return;

  const ids=[...new Set(
    (productosStockSeleccionadosBorrar||[])
      .map(Number)
      .filter((id)=>Number.isInteger(id)&&id>0)
  )];

  if(!ids.length){
    alert("Selecciona al menos un producto.");
    return;
  }

  const seleccionados=productos.filter((p)=>ids.includes(Number(p.id)));
  const conStock=seleccionados.filter((producto)=>{
    const total=existenciasInventario
      .filter((e)=>Number(e.producto_id)===Number(producto.id))
      .reduce((s,e)=>s+Number(e.stock||0),0);
    return total!==0;
  });
  const idsConStock = conStock.length
    ? conStock.map((p)=>Number(p.id))
    : ids;
  const confirmar=window.confirm(
    `¿ENCERAR ${idsConStock.length} producto(s) seleccionado(s)?\n\n`+
    "El servidor verificará que todas sus existencias queden realmente en 0 "+
    "antes de confirmar la operación."
  );
  if(!confirmar)return;

  try{
    const token=localStorage.getItem("token");
    const institucionId=obtenerInstitucionActivaId();

    const res=await fetch(`${API_URL}/api/inventario/encerar-seleccionados`,{
      method:"POST",
      headers:{
        "Content-Type":"application/json",
        Authorization:`Bearer ${token}`,
      },
      body:JSON.stringify({
        institucion_id:Number(institucionId),
        ids:idsConStock,
        observacion:"Encerado masivo manual desde Existencias actuales",
      }),
    });

    let data={};
    try{data=await res.json();}catch(_e){}

    if(!res.ok){
      throw new Error(
        data.message||data.error||"No se pudieron encerar los productos."
      );
    }

    if(data.verificado!==true){
      throw new Error(
        "El servidor no pudo verificar que todos los stocks quedaran en 0."
      );
    }

    setProductosStockSeleccionadosBorrar([]);

    // Recarga real desde PostgreSQL, sin caché.
    await cargarExistenciasInventario();
    await cargarProductos();

    alert(
      `${Number(data.productos_afectados||idsConStock.length)} producto(s) `+
      `encerado(s) y verificado(s) correctamente en stock 0.`
    );
  }catch(error){
    console.error("Error encerando seleccionados:",error);
    await cargarExistenciasInventario();
    alert(error.message||"No se pudieron encerar los productos.");
  }
};

const desactivarProducto = async (productoId) => {
  setProductos((prev) =>
    prev.map((p) =>
      Number(p.id) === Number(productoId)
        ? { ...p, activo: false }
        : p
    )
  );

  setProductoDetalle((prev) =>
    prev && Number(prev.id) === Number(productoId)
      ? { ...prev, activo: false }
      : prev
  );

  try {
    const token = localStorage.getItem("token");

    const res = await fetch(`${API_URL}/api/productos/${productoId}/desactivar`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });

    if (!res.ok) {
      const texto = await res.text();
      console.warn("No se pudo desactivar en backend:", texto);
    }
  } catch (error) {
    console.error("Error desactivando producto:", error);
  }

  return true;
};

const reactivarProducto = async (productoId) => {
  setProductos((prev) =>
    prev.map((p) =>
      Number(p.id) === Number(productoId)
        ? { ...p, activo: true }
        : p
    )
  );

  setProductoDetalle((prev) =>
    prev && Number(prev.id) === Number(productoId)
      ? { ...prev, activo: true }
      : prev
  );

  try {
    const token = localStorage.getItem("token");

    const res = await fetch(`${API_URL}/api/productos/${productoId}/reactivar`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });

    if (!res.ok) {
      const texto = await res.text();
      console.warn("No se pudo reactivar en backend:", texto);
    }
  } catch (error) {
    console.error("Error reactivando producto:", error);
  }

  return true;
};

const limpiarFiltrosVentas = () => {
  setVistaVentasInterna("consultar");
};


const crearPuntoOperacion=async(e)=>{
  e.preventDefault();const nombre=String(nuevoPuntoForm.nombre||"").trim();if(!nombre)return alert("Ingresa el nombre del punto.");
  try{const token=localStorage.getItem("token"),institucionId=obtenerInstitucionActivaId();
    const res=await fetch(`${API_URL}/api/puntos`,{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${token}`},body:JSON.stringify({institucion_id:Number(institucionId),...nuevoPuntoForm})});
    const data=await res.json();if(!res.ok)throw new Error(data.message||"Error creando punto");
    setNuevoPuntoForm({nombre:"",codigo:"",descripcion:""});await Promise.all([cargarPuntosOperacion(),cargarExistenciasInventario()]);alert(`Punto ${data.nombre} creado.`);
  }catch(e){alert(e.message||"No se pudo crear el punto")}
};

const comenzarEdicionPunto=(punto)=>{
  setEditarPuntoStock({
    id:punto.id,
    nombre:punto.nombre||"",
    codigo:punto.codigo||"",
    descripcion:punto.descripcion||"",
  });
};

const guardarEdicionPunto=async(e)=>{
  e.preventDefault();

  if(!editarPuntoStock?.id){
    return;
  }

  const nombre=String(editarPuntoStock.nombre||"").trim();

  if(!nombre){
    alert("El nombre del punto es obligatorio.");
    return;
  }

  try{
    const token=localStorage.getItem("token");
    const institucionId=obtenerInstitucionActivaId();

    const res=await fetch(
      `${API_URL}/api/puntos/${editarPuntoStock.id}`,
      {
        method:"PUT",
        headers:{
          "Content-Type":"application/json",
          Authorization:`Bearer ${token}`,
        },
        body:JSON.stringify({
          institucion_id:Number(institucionId),
          nombre,
          codigo:editarPuntoStock.codigo,
          descripcion:editarPuntoStock.descripcion,
        }),
      }
    );

    const data=await res.json();

    if(!res.ok){
      throw new Error(data.message||"No se pudo editar el punto");
    }

    setEditarPuntoStock(null);

    await Promise.all([
      cargarPuntosOperacion(),
      cargarExistenciasInventario(),
    ]);

    alert("Punto actualizado correctamente.");
  }catch(error){
    alert(error.message||"No se pudo editar el punto.");
  }
};


const cargarInstitucionesTransferencia=async()=>{
  /*
   * POS NUBE ya tiene el catálogo de instituciones en INSTITUCIONES.
   * No consultamos /api/instituciones porque la base actual no usa
   * una tabla "instituciones".
   */
  const lista=Array.isArray(INSTITUCIONES)?INSTITUCIONES:[];
  setInstitucionesTransferencia(lista);
  return lista;
};

const cargarPuntosDestinoLocal=async(institucionDestinoId)=>{
  try{
    if(!institucionDestinoId){
      setPuntosDestinoLocal([]);
      return;
    }

    const token=localStorage.getItem("token");

    const res=await fetch(
      `${API_URL}/api/inventario/destinos-locales?institucion_destino_id=${Number(institucionDestinoId)}&t=${Date.now()}`,
      {
        headers:{
          Authorization:`Bearer ${token}`,
        },
        cache:"no-store",
      }
    );

    const data=await res.json();

    if(!res.ok){
      throw new Error(
        data.message||"No se pudieron cargar los puntos destino"
      );
    }

    setPuntosDestinoLocal(
      Array.isArray(data)
        ? data.filter((p)=>p.activo!==false)
        : []
    );
  }catch(error){
    console.error(error);
    setPuntosDestinoLocal([]);
    alert(
      error.message||
      "No se pudieron cargar los puntos del local destino."
    );
  }
};

const abrirPanelMovimientoStock=async(producto)=>{
  setPanelMovimientoStock(producto);
  setMovimientoStock(null);
  setStockTransferencia(null);
  setBajaStock(null);
  setTransferenciaLocales(null);
};

const seleccionarConceptoStock=async(tipo)=>{
  if(!panelMovimientoStock)return;

  if(tipo==="COMPRA"||tipo==="PRODUCCION"){
    setMovimientoStock({
      ...panelMovimientoStock,
      concepto:tipo,
      cantidad:"1",
      observacion:"",
    });
    return;
  }

  if(tipo==="TRANSFERIR_UBICACIONES"){
    setStockTransferencia({
      ...panelMovimientoStock,
      ubicacion_origen:jornadaActiva?.punto_nombre||"PRINCIPAL",
      ubicacion_destino:"",
      cantidad:"1",
      observacion:"",
    });
    return;
  }

  if(tipo==="TRANSFERIR_LOCALES"){
    await cargarInstitucionesTransferencia();
    setPuntosDestinoLocal([]);
    setTransferenciaLocales({
      ...panelMovimientoStock,
      institucion_destino_id:"",
      punto_destino_id:"",
      cantidad:"1",
      observacion:"",
    });
    return;
  }

  if(tipo==="BAJA"){
    setBajaStock({
      ...panelMovimientoStock,
      ubicacion:jornadaActiva?.punto_nombre||"PRINCIPAL",
      cantidad:"1",
      motivo_baja:"DAÑO",
      observacion:"",
    });
  }
};

const confirmarTransferenciaLocales=async()=>{
  if(!transferenciaLocales)return;

  const institucionDestinoId=Number(
    transferenciaLocales.institucion_destino_id
  );
  const puntoDestinoId=Number(
    transferenciaLocales.punto_destino_id
  );
  const cantidad=Number(transferenciaLocales.cantidad||0);
  const observacion=String(
    transferenciaLocales.observacion||""
  ).trim();

  if(!institucionDestinoId||!puntoDestinoId){
    alert("Selecciona el local y el punto destino.");
    return;
  }

  if(!Number.isInteger(cantidad)||cantidad<=0){
    alert("Ingresa una cantidad válida mayor a 0.");
    return;
  }

  if(!observacion){
    alert("La observación es obligatoria.");
    return;
  }

  try{
    const token=localStorage.getItem("token");
    const institucionId=obtenerInstitucionActivaId();

    const res=await fetch(
      `${API_URL}/api/inventario/transferir-locales`,
      {
        method:"POST",
        headers:{
          "Content-Type":"application/json",
          Authorization:`Bearer ${token}`,
        },
        body:JSON.stringify({
          institucion_id:Number(institucionId),
          jornada_id:null,
          producto_id:Number(transferenciaLocales.id),
          institucion_destino_id:institucionDestinoId,
          punto_destino_id:puntoDestinoId,
          cantidad,
          observacion,
        }),
      }
    );

    const data=await res.json();

    if(!res.ok){
      throw new Error(
        data.message||"No se pudo transferir entre locales"
      );
    }

    setTransferenciaLocales(null);
    setPanelMovimientoStock(null);
    await cargarExistenciasInventario();

    alert(
      `Transferencia realizada.\nReferencia: ${data.referencia||"-"}`
    );
  }catch(error){
    alert(
      error.message||
      "No se pudo realizar la transferencia entre locales."
    );
  }
};


const cargarProveedoresStock=async()=>{
  try{
    const token=localStorage.getItem("token");
    const institucionId=obtenerInstitucionActivaId();

    if(!token||!institucionId){
      setProveedoresStock([]);
      return [];
    }

    const res=await fetch(
      `${API_URL}/api/inventario/proveedores?institucion_id=${Number(institucionId)}&t=${Date.now()}`,
      {
        headers:{Authorization:`Bearer ${token}`},
        cache:"no-store",
      }
    );

    const data=await res.json();

    if(!res.ok){
      throw new Error(data.message||"No se pudieron cargar los proveedores");
    }

    const lista=Array.isArray(data)?data:[];
    setProveedoresStock(lista);
    return lista;
  }catch(error){
    console.error("Error cargando proveedores de Stock:",error);
    setProveedoresStock([]);
    return [];
  }
};


const cargarFamiliasStock=async()=>{
  try{
    const token=localStorage.getItem("token");
    const institucionId=obtenerInstitucionActivaId();

    if(!token||!institucionId){
      setFamiliasCatalogoStock([]);
      return [];
    }

    const res=await fetch(
      `${API_URL}/api/inventario/familias?institucion_id=${Number(institucionId)}&t=${Date.now()}`,
      {
        headers:{Authorization:`Bearer ${token}`},
        cache:"no-store",
      }
    );

    const data=await res.json();

    if(!res.ok){
      throw new Error(data.message||"No se pudieron cargar las familias");
    }

    const lista=Array.isArray(data)?data:[];
    setFamiliasCatalogoStock(lista);
    return lista;
  }catch(error){
    console.error("Error cargando familias de Stock:",error);
    setFamiliasCatalogoStock([]);
    return [];
  }
};

const normalizarEncabezadoStockExcel=(valor)=>
  String(valor??"")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g,"")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g,"_")
    .replace(/^_+|_+$/g,"");

const obtenerCampoStockFlexible=(filaNormalizada,aliases,valorDefecto="")=>{
  for(const alias of aliases){
    const clave=normalizarEncabezadoStockExcel(alias);
    if(
      Object.prototype.hasOwnProperty.call(filaNormalizada,clave)&&
      String(filaNormalizada[clave]??"").trim()!==""
    ){
      return filaNormalizada[clave];
    }
  }
  return valorDefecto;
};

const leerExcelStockCatalogo=(archivo)=>
  new Promise((resolve,reject)=>{
    const reader=new FileReader();

    reader.onload=(evento)=>{
      try{
        const workbook=XLSX.read(evento.target.result,{type:"array"});
        const hoja=workbook.SheetNames[0];

        if(!hoja){
          throw new Error("El archivo Excel no contiene hojas.");
        }

        const filas=XLSX.utils.sheet_to_json(
          workbook.Sheets[hoja],
          {defval:"",raw:false}
        );

        resolve(Array.isArray(filas)?filas:[]);
      }catch(error){
        reject(error);
      }
    };

    reader.onerror=()=>reject(new Error("No se pudo leer el archivo Excel."));
    reader.readAsArrayBuffer(archivo);
  });

const descargarPlantillaProveedoresStock=()=>{
  const worksheet=XLSX.utils.aoa_to_sheet([
    ["NOMBRE","RUC_CEDULA"],
    ["Distribuidora ABC","1790012345001"],
  ]);
  const workbook=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook,worksheet,"Proveedores");
  XLSX.writeFile(workbook,"plantilla_proveedores.xlsx");
};

const descargarPlantillaFamiliasStock=()=>{
  const worksheet=XLSX.utils.aoa_to_sheet([
    ["NOMBRE","CODIGO","MATERIA_PRIMA","ESTADO"],
    ["Bebidas","BEB","NO","ACTIVO"],
    ["Carnes","CAR","SI","ACTIVO"],
  ]);
  const workbook=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook,worksheet,"Familias");
  XLSX.writeFile(workbook,"plantilla_familias.xlsx");
};

const importarProveedoresStockExcel=async(event)=>{
  const archivo=event.target.files?.[0];
  event.target.value="";

  if(!archivo)return;

  try{
    setImportandoProveedoresStock(true);

    const filas=await leerExcelStockCatalogo(archivo);
    const proveedores=filas
      .map((fila)=>{
        const normalizada={};
        Object.entries(fila||{}).forEach(([clave,valor])=>{
          normalizada[normalizarEncabezadoStockExcel(clave)]=valor;
        });

        return {
          nombre:String(
            obtenerCampoStockFlexible(
              normalizada,
              [
                "NOMBRE",
                "NOMBRE_PROVEEDOR",
                "PROVEEDOR",
                "RAZON_SOCIAL",
                "RAZÓN_SOCIAL",
                "NOMBRE_COMERCIAL",
                "EMPRESA",
                "COMPAÑIA",
                "COMPAÑÍA",
              ],
              ""
            )
          ).trim(),
          ruc_cedula:String(
            obtenerCampoStockFlexible(
              normalizada,
              [
                "RUC_CEDULA",
                "RUC/CEDULA",
                "RUC",
                "CEDULA",
                "CÉDULA",
                "IDENTIFICACION",
                "IDENTIFICACIÓN",
                "DOCUMENTO",
                "NUMERO_DOCUMENTO",
                "NIT",
                "TAX_ID",
              ],
              ""
            )
          ).trim(),
        };
      })
      .filter((p)=>p.nombre&&p.ruc_cedula);

    if(!proveedores.length){
      alert("No se encontraron proveedores válidos. Se aceptan columnas equivalentes como Nombre/Proveedor/Razón social y RUC/Cédula/Identificación. Las columnas adicionales se ignoran.");
      return;
    }

    const token=localStorage.getItem("token");
    const institucionId=obtenerInstitucionActivaId();

    const res=await fetch(`${API_URL}/api/inventario/proveedores/importar`,{
      method:"POST",
      headers:{
        "Content-Type":"application/json",
        Authorization:`Bearer ${token}`,
      },
      body:JSON.stringify({
        institucion_id:Number(institucionId),
        proveedores,
      }),
    });

    const data=await res.json();

    if(!res.ok){
      throw new Error(data.message||data.error||"No se pudieron importar los proveedores.");
    }

    await cargarProveedoresStock();

    alert(
      `Proveedores importados.\n`+
      `Procesados: ${Number(data.procesados||0)}\n`+
      `Nuevos: ${Number(data.nuevos||0)}\n`+
      `Actualizados: ${Number(data.actualizados||0)}`
    );
  }catch(error){
    console.error("Error importando proveedores:",error);
    alert(error.message||"No se pudo importar el Excel de proveedores.");
  }finally{
    setImportandoProveedoresStock(false);
  }
};

const importarFamiliasStockExcel=async(event)=>{
  const archivo=event.target.files?.[0];
  event.target.value="";

  if(!archivo)return;

  try{
    setImportandoFamiliasStock(true);

    const filas=await leerExcelStockCatalogo(archivo);
    const familias=filas
      .map((fila)=>{
        const normalizada={};
        Object.entries(fila||{}).forEach(([clave,valor])=>{
          normalizada[normalizarEncabezadoStockExcel(clave)]=valor;
        });

        return {
          nombre:String(
            obtenerCampoStockFlexible(
              normalizada,
              [
                "NOMBRE",
                "FAMILIA",
                "NOMBRE_FAMILIA",
                "CATEGORIA",
                "CATEGORÍA",
                "GRUPO",
                "LINEA",
                "LÍNEA",
              ],
              ""
            )
          ).trim(),
          codigo:String(
            obtenerCampoStockFlexible(
              normalizada,
              ["CODIGO","CÓDIGO","CODIGO_FAMILIA","COD","SKU"],
              ""
            )
          ).trim(),
          materia_prima:String(
            obtenerCampoStockFlexible(
              normalizada,
              [
                "MATERIA_PRIMA",
                "MATERIA PRIMA",
                "ES_MATERIA_PRIMA",
                "INSUMO",
              ],
              "NO"
            )
          )
            .trim()
            .toUpperCase(),
          estado:String(
            obtenerCampoStockFlexible(
              normalizada,
              ["ESTADO","ACTIVO","STATUS"],
              "ACTIVO"
            )
          )
            .trim()
            .toUpperCase(),
        };
      })
      .filter((f)=>f.nombre);

    if(!familias.length){
      alert(
        "No se encontraron familias válidas. Se aceptan columnas equivalentes como Nombre/Familia/Categoría. Código, Materia prima y Estado son opcionales; las columnas adicionales se ignoran."
      );
      return;
    }

    const token=localStorage.getItem("token");
    const institucionId=obtenerInstitucionActivaId();

    const res=await fetch(`${API_URL}/api/inventario/familias/importar`,{
      method:"POST",
      headers:{
        "Content-Type":"application/json",
        Authorization:`Bearer ${token}`,
      },
      body:JSON.stringify({
        institucion_id:Number(institucionId),
        familias,
      }),
    });

    const data=await res.json();

    if(!res.ok){
      throw new Error(data.message||data.error||"No se pudieron importar las familias.");
    }

    await cargarFamiliasStock();

    alert(
      `Familias importadas.\n`+
      `Procesadas: ${Number(data.procesadas||0)}\n`+
      `Nuevas: ${Number(data.nuevas||0)}\n`+
      `Actualizadas: ${Number(data.actualizadas||0)}`
    );
  }catch(error){
    console.error("Error importando familias:",error);
    alert(error.message||"No se pudo importar el Excel de familias.");
  }finally{
    setImportandoFamiliasStock(false);
  }
};


const limpiarOperacionStock=()=>{
  setGuardandoStockOperacion(false);
  setStockConfirmacion(null);
  setStockItemsOperacion({});
  setStockBusquedaOperacion("");
  setStockFamiliaOperacion("TODAS");
  setStockCompraForm({
    proveedor_id:"",
    proveedor_nuevo:"",
    numero_factura:"",
    observacion:"",
  });
  setStockOperacionForm({
    observacion:"",
    ubicacion_origen:"",
    ubicacion_destino:"",
    institucion_destino_id:"",
    punto_destino_id:"",
    destinatario_cortesia:"",
  });
  setStockConfirmacion(null);
};

const cambiarSeccionStock=(valor)=>{
  setStockSeccion(valor);
  setStockTipoIngreso("");
  setStockTipoEgreso("");
  limpiarOperacionStock();
};

const cambiarTipoIngresoStock=async(valor)=>{
  setStockTipoIngreso(valor);
  setStockTipoEgreso("");
  limpiarOperacionStock();

  if(valor==="COMPRA"){
    await Promise.all([
      cargarProveedoresStock(),
      cargarFamiliasStock(),
    ]);
  }

  if(valor==="TRANSFERENCIA_UBICACIONES"){
    const institucionId=obtenerInstitucionActivaId();
    const sugerida=normalizarUbicacionFrontend(
      puntoInventarioSeleccionado||localNuevaOrden||"PRINCIPAL",
      institucionId
    );
    const puntosDisponibles=(Array.isArray(puntosInventario)?puntosInventario:[])
      .map((p)=>normalizarUbicacionFrontend(p,institucionId))
      .filter(Boolean);

    setStockOperacionForm((prev)=>({
      ...prev,
      ubicacion_origen:puntosDisponibles.includes(sugerida)?sugerida:"",
      ubicacion_destino:"",
    }));
  }

  if(valor==="TRANSFERENCIA_LOCALES"){
    await cargarInstitucionesTransferencia();
  }
};

const cambiarTipoEgresoStock=(valor)=>{
  setStockTipoEgreso(valor);
  setStockTipoIngreso("");
  limpiarOperacionStock();
};

const toggleProductoOperacionStock=(producto)=>{
  setStockItemsOperacion((prev)=>{
    const copia={...prev};
    const id=String(producto.id);

    if(Object.prototype.hasOwnProperty.call(copia,id)){
      delete copia[id];
    }else{
      // Se deja vacío para que el usuario escriba la cantidad sin un 0 inicial.
      copia[id]="";
    }

    return copia;
  });
};

const seleccionarTodosProductosOperacionStock=()=>{
  setStockItemsOperacion((prev)=>{
    const copia={...prev};

    // Selecciona TODOS los productos visibles según búsqueda/familia actual.
    // Conserva cantidades que el usuario ya haya escrito.
    productosOperacionStock.forEach((producto)=>{
      const id=String(producto.id);
      if(!Object.prototype.hasOwnProperty.call(copia,id)){
        copia[id]="";
      }
    });

    return copia;
  });
};

const quitarSeleccionProductosOperacionStock=()=>{
  setStockItemsOperacion((prev)=>{
    const copia={...prev};

    // Quita únicamente los productos visibles del filtro actual.
    // Así se puede trabajar por familias sin perder selecciones de otras familias.
    productosOperacionStock.forEach((producto)=>{
      delete copia[String(producto.id)];
    });

    return copia;
  });
};

const totalSeleccionadosOperacionStock=()=>{
  return Object.keys(stockItemsOperacion).length;
};

const todosVisiblesSeleccionadosOperacionStock=()=>{
  return (
    productosOperacionStock.length>0 &&
    productosOperacionStock.every((producto)=>
      Object.prototype.hasOwnProperty.call(
        stockItemsOperacion,
        String(producto.id)
      )
    )
  );
};

const cambiarCantidadOperacionStock=(productoId,valor)=>{
  const texto=String(valor??"").trim();

  setStockItemsOperacion((prev)=>({
    ...prev,
    [String(productoId)]:
      texto===""
        ?""
        :String(Math.max(0,Math.trunc(Number(texto)||0))),
  }));
};

const itemsValidosOperacionStock=()=>{
  return Object.entries(stockItemsOperacion)
    .map(([producto_id,cantidad])=>({
      producto_id:Number(producto_id),
      cantidad:Number(cantidad),
    }))
    .filter(
      (item)=>
        item.producto_id &&
        Number.isInteger(item.cantidad) &&
        item.cantidad>0
    );
};

const abrirConfirmacionStock=(confirmacion)=>{
  if(!confirmacion)return;

  setGuardandoStockOperacion(false);
  setStockResultado(null);
  setStockConfirmacion(confirmacion);

  setTimeout(()=>{
    const panel=document.getElementById(
      "stock-confirmacion-panel"
    );

    if(panel&&typeof panel.scrollIntoView==="function"){
      panel.scrollIntoView({
        behavior:"auto",
        block:"start",
      });
    }
  },120);
};

const prepararConfirmacionOperacionStock=()=>{
  // POS NUBE SIN JORNADAS:
  // Stock se opera por usuario autenticado + ubicación, sin abrir/cerrar jornada.
  const rolStockActual=normalizarRol(usuario?.rol);
  const requiereJornadaStock=false;

  const items=itemsValidosOperacionStock();

  if(!items.length){
    alert("Selecciona al menos un producto e ingresa una cantidad mayor a 0.");
    return;
  }

  if(stockSeccion==="INGRESOS"){
    if(!stockTipoIngreso){
      alert("Selecciona el tipo de ingreso.");
      return;
    }

    if(stockTipoIngreso==="COMPRA"){
      if(
        !stockCompraForm.proveedor_id &&
        !String(stockCompraForm.proveedor_nuevo||"").trim()
      ){
        alert("Selecciona o ingresa un proveedor.");
        return;
      }

      if(!String(stockCompraForm.numero_factura||"").trim()){
        alert("Ingresa el número de factura.");
        return;
      }
    }

    if(stockTipoIngreso==="TRANSFERENCIA_UBICACIONES"){
      const institucionId=obtenerInstitucionActivaId();
      const origen=normalizarUbicacionFrontend(
        stockOperacionForm.ubicacion_origen||"",
        institucionId
      );
      const destino=normalizarUbicacionFrontend(
        stockOperacionForm.ubicacion_destino||"",
        institucionId
      );

      if(!String(stockOperacionForm.ubicacion_origen||"").trim()){
        alert("Selecciona la ubicación origen.");
        return;
      }

      if(!String(stockOperacionForm.ubicacion_destino||"").trim()){
        alert("Selecciona la ubicación destino.");
        return;
      }

      if(normalizarTexto(origen)===normalizarTexto(destino)){
        alert("El punto origen y destino deben ser diferentes.");
        return;
      }

      // No permitir transferir productos sin stock real en la ubicación origen.
      for(const item of items){
        const producto=productos.find(
          (p)=>Number(p.id)===Number(item.producto_id)
        );
        const disponible=Number(
          stockProductoEnPunto(item.producto_id,origen)||0
        );
        const solicitado=Number(item.cantidad||0);

        if(disponible<=0){
          alert(
            `${producto?.nombre||`Producto #${item.producto_id}`}: `+
            `no tiene stock disponible en ${origen}.`
          );
          return;
        }

        if(solicitado>disponible){
          alert(
            `${producto?.nombre||`Producto #${item.producto_id}`}: `+
            `stock insuficiente en ${origen}. `+
            `Disponible: ${disponible}. Solicitado: ${solicitado}.`
          );
          return;
        }
      }
    }

    if(stockTipoIngreso==="TRANSFERENCIA_LOCALES"){
      if(
        !Number(stockOperacionForm.institucion_destino_id) ||
        !Number(stockOperacionForm.punto_destino_id)
      ){
        alert("Selecciona el local y la ubicación destino.");
        return;
      }
    }

    if(
      ["PRODUCCION_COCINA","OTROS","TRANSFERENCIA_UBICACIONES","TRANSFERENCIA_LOCALES"]
        .includes(stockTipoIngreso) &&
      !String(stockOperacionForm.observacion||"").trim()
    ){
      alert("La observación es obligatoria.");
      return;
    }

    const esTransferenciaUbicaciones=
      stockTipoIngreso==="TRANSFERENCIA_UBICACIONES";

    abrirConfirmacionStock({
      grupo:"INGRESOS",
      tipo:stockTipoIngreso,
      items,
      ...(esTransferenciaUbicaciones
        ? {
            ubicacion_origen:normalizarUbicacionFrontend(
              stockOperacionForm.ubicacion_origen,
              obtenerInstitucionActivaId()
            ),
            ubicacion_destino:normalizarUbicacionFrontend(
              stockOperacionForm.ubicacion_destino,
              obtenerInstitucionActivaId()
            ),
          }
        : {}),
    });
    return;
  }

  if(stockSeccion==="EGRESOS"){
    if(!stockTipoEgreso){
      alert("Selecciona BAJA o CORTESÍA.");
      return;
    }

    if(!String(stockOperacionForm.observacion||"").trim()){
      alert("La observación es obligatoria.");
      return;
    }

    if(
      stockTipoEgreso==="CORTESIA" &&
      !String(stockOperacionForm.destinatario_cortesia||"").trim()
    ){
      alert("Indica a quién se entrega la cortesía.");
      return;
    }

    abrirConfirmacionStock({
      grupo:"EGRESOS",
      tipo:stockTipoEgreso,
      items,
    });
  }
};

const fetchStockConTimeout=async(url,opciones={},timeoutMs=20000)=>{
  const controller=new AbortController();
  const timeoutId=setTimeout(()=>controller.abort(),timeoutMs);

  try{
    return await fetch(url,{
      ...opciones,
      signal:controller.signal,
    });
  }catch(error){
    if(error?.name==="AbortError"){
      throw new Error(
        "El servidor tardó demasiado en responder. Verifica la conexión y vuelve a intentar."
      );
    }

    throw error;
  }finally{
    clearTimeout(timeoutId);
  }
};

const confirmarOperacionStockNueva=async(confirmacionForzada=null)=>{
  const confirmacionActual=confirmacionForzada||stockConfirmacion;

  if(!confirmacionActual||guardandoStockOperacion)return;

  try{
    setGuardandoStockOperacion(true);

    const token=localStorage.getItem("token");
    const institucionId=obtenerInstitucionActivaId();
    const items=confirmacionActual.items||[];

    if(confirmacionActual.grupo==="INGRESOS"){
      if(
        ["COMPRA","PRODUCCION_COCINA","OTROS"].includes(
          confirmacionActual.tipo
        )
      ){
        const res=await fetchStockConTimeout(
          `${API_URL}/api/inventario/ingresos/masivo`,
          {
            method:"POST",
            headers:{
              "Content-Type":"application/json",
              Authorization:`Bearer ${token}`,
            },
            body:JSON.stringify({
              institucion_id:Number(institucionId),
              jornada_id:null,
              ubicacion_operacion:String(puntoInventarioSeleccionado||localNuevaOrden||"PRINCIPAL"),
              tipo_ingreso:confirmacionActual.tipo,
              proveedor_id:
                confirmacionActual.tipo==="COMPRA"
                  ? Number(stockCompraForm.proveedor_id||0)||null
                  : null,
              proveedor_nombre:
                confirmacionActual.tipo==="COMPRA"
                  ? String(stockCompraForm.proveedor_nuevo||"").trim()||null
                  : null,
              numero_factura:
                confirmacionActual.tipo==="COMPRA"
                  ? String(stockCompraForm.numero_factura||"").trim()
                  : null,
              observacion:
                confirmacionActual.tipo==="COMPRA"
                  ? String(stockCompraForm.observacion||"").trim()
                  : String(stockOperacionForm.observacion||"").trim(),
              items,
            }),
          }
        );

        const data=await res.json();

        if(!res.ok){
          throw new Error(
            data.message||
            data.error||
            "No se pudo registrar el ingreso"
          );
        }
      }else if(confirmacionActual.tipo==="TRANSFERENCIA_UBICACIONES"){
        for(const item of items){
          const res=await fetchStockConTimeout(
            `${API_URL}/api/inventario/transferir`,
            {
              method:"POST",
              headers:{
                "Content-Type":"application/json",
                Authorization:`Bearer ${token}`,
              },
              body:JSON.stringify({
                institucion_id:Number(institucionId),
                jornada_id:null,
                ubicacion_origen:String(
                  confirmacionActual.ubicacion_origen||
                  stockOperacionForm.ubicacion_origen||
                  ""
                ).trim(),
                ubicacion_operacion:String(
                  confirmacionActual.ubicacion_origen||
                  stockOperacionForm.ubicacion_origen||
                  ""
                ).trim(),
                producto_id:Number(item.producto_id),
                ubicacion_destino:String(
                  confirmacionActual.ubicacion_destino||
                  stockOperacionForm.ubicacion_destino||
                  ""
                ).trim(),
                cantidad:Number(item.cantidad),
                observacion:String(
                  stockOperacionForm.observacion||""
                ).trim(),
              }),
            }
          );

          const data=await res.json();

          if(!res.ok){
            throw new Error(
              data.message||
              `No se pudo transferir el producto ${item.producto_id}`
            );
          }
        }
      }else if(confirmacionActual.tipo==="TRANSFERENCIA_LOCALES"){
        for(const item of items){
          const res=await fetchStockConTimeout(
            `${API_URL}/api/inventario/transferir-locales`,
            {
              method:"POST",
              headers:{
                "Content-Type":"application/json",
                Authorization:`Bearer ${token}`,
              },
              body:JSON.stringify({
                institucion_id:Number(institucionId),
                jornada_id:null,
                ubicacion_operacion:String(puntoInventarioSeleccionado||localNuevaOrden||"PRINCIPAL"),
                producto_id:Number(item.producto_id),
                institucion_destino_id:Number(
                  stockOperacionForm.institucion_destino_id
                ),
                punto_destino_id:Number(
                  stockOperacionForm.punto_destino_id
                ),
                cantidad:Number(item.cantidad),
                observacion:String(
                  stockOperacionForm.observacion||""
                ).trim(),
              }),
            }
          );

          const data=await res.json();

          if(!res.ok){
            throw new Error(
              data.message||
              `No se pudo transferir el producto ${item.producto_id}`
            );
          }
        }
      }
    }else{
      const res=await fetchStockConTimeout(
        `${API_URL}/api/inventario/egresos/masivo`,
        {
          method:"POST",
          headers:{
            "Content-Type":"application/json",
            Authorization:`Bearer ${token}`,
          },
          body:JSON.stringify({
            institucion_id:Number(institucionId),
            jornada_id:null,
            ubicacion_operacion:String(puntoInventarioSeleccionado||localNuevaOrden||"PRINCIPAL"),
            tipo_egreso:confirmacionActual.tipo,
            destinatario_cortesia:
              confirmacionActual.tipo==="CORTESIA"
                ? String(
                    stockOperacionForm.destinatario_cortesia||""
                  ).trim()
                : null,
            observacion:String(
              stockOperacionForm.observacion||""
            ).trim(),
            items,
          }),
        }
      );

      const data=await res.json();

      if(!res.ok){
        throw new Error(
          data.message||
          data.error||
          "No se pudo registrar el egreso"
        );
      }
    }

    const resultadoItems=(items||[]).map((item)=>{
      const producto=productos.find(
        (p)=>Number(p.id)===Number(item.producto_id)
      );

      const esTransferencia=[
        "TRANSFERENCIA_UBICACIONES",
        "TRANSFERENCIA_LOCALES",
      ].includes(confirmacionActual.tipo);

      const signo=
        confirmacionActual.grupo==="EGRESOS"||esTransferencia
          ? "-"
          : "+";

      const stockAnterior=Number(
        stockProductoEnPunto(
          item.producto_id,
          puntoInventarioSeleccionado||
            localNuevaOrden||
            "PRINCIPAL"
        )||0
      );

      const cantidadMovimiento=Number(item.cantidad||0);

      const stockFinal=Math.max(
        0,
        signo==="-"
          ? stockAnterior-cantidadMovimiento
          : stockAnterior+cantidadMovimiento
      );

      return{
        producto_id:Number(item.producto_id),
        nombre:
          producto?.nombre||
          `Producto #${item.producto_id}`,
        codigo:producto?.codigo||"-",
        familia:producto?.categoria||"-",
        cantidad:cantidadMovimiento,
        cantidad_texto:
          `${signo}${cantidadMovimiento}`,
        stock_anterior:stockAnterior,
        stock_final:stockFinal,
      };
    });

    setStockConfirmacion(null);

    setStockResultado({
      grupo:confirmacionActual.grupo,
      tipo:confirmacionActual.tipo,
      ubicacion:jornadaActiva?.punto_nombre||"-",
      operador:
        jornadaActiva?.usuario_nombre||
        jornadaActiva?.usuario_correo||
        usuario?.nombre||
        usuario?.correo||
        "-",
      jornada_id:jornadaActiva?.id||null,
      items:resultadoItems,
      total_productos:resultadoItems.length,
      fecha:new Date().toISOString(),
    });

    // Limpiamos los campos de captura, pero NO el resultado que acabamos de mostrar.
    setStockItemsOperacion({});
    setStockBusquedaOperacion("");
    setStockFamiliaOperacion("TODAS");
    setStockCompraForm({
      proveedor_id:"",
      proveedor_nuevo:"",
      numero_factura:"",
      observacion:"",
    });
    setStockOperacionForm({
      observacion:"",
      ubicacion_origen:"",
      ubicacion_destino:"",
      institucion_destino_id:"",
      punto_destino_id:"",
      destinatario_cortesia:"",
    });

    setGuardandoStockOperacion(false);

    setTimeout(()=>{
      const panel=document.getElementById(
        "stock-resultado-panel"
      );

      if(panel&&typeof panel.scrollIntoView==="function"){
        panel.scrollIntoView({
          behavior:"smooth",
          block:"center",
        });
      }
    },120);

    Promise.all([
      cargarProductos(),
      cargarExistenciasInventario(),
    ]).catch((error)=>{
      console.error(
        "Error refrescando Stock después de guardar:",
        error
      );
    });
  }catch(error){
    console.error("Error confirmando operación Stock:",error);
    alert(
      error.message||
      "No se pudo confirmar el movimiento de Stock."
    );
  }finally{
    setGuardandoStockOperacion(false);
  }
};

const crearProductoDesdeStock=async(e)=>{
  e.preventDefault();
  const rolCrearProductoStock=normalizarRol(usuario?.rol);
  const requiereJornadaCrearProducto=false;
  const cantidad=Number(nuevoProductoStockForm.cantidad_inicial||0);
  if(!nuevoProductoStockForm.nombre.trim())return alert("Nombre obligatorio.");
  if(!Number.isInteger(cantidad)||cantidad<0)return alert("Cantidad inicial inválida.");
  try{const token=localStorage.getItem("token"),institucionId=obtenerInstitucionActivaId();
    const res=await fetch(`${API_URL}/api/productos`,{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${token}`},body:JSON.stringify({
      institucion_id:Number(institucionId),
      // POS NUBE SIN JORNADAS: no se envía jornada_id.
      nombre:nuevoProductoStockForm.nombre.trim(),codigo:nuevoProductoStockForm.codigo.trim()||null,
      precio:Number(nuevoProductoStockForm.precio||0),stock:cantidad,stock_minimo:Number(nuevoProductoStockForm.stock_minimo||0),
      categoria:nuevoProductoStockForm.categoria.trim()||null,concepto_inicial:nuevoProductoStockForm.concepto_inicial,
      observacion_inicial:nuevoProductoStockForm.observacion_inicial.trim()||"Ingreso inicial desde Stock",
      ubicacion_inicial:
        nuevoProductoStockForm.ubicacion_inicial ||
        jornadaActiva?.punto_nombre ||
        "PRINCIPAL"
    })});
    const data=await res.json();if(!res.ok)throw new Error(data.message||"Error creando producto");
    setMostrarNuevoProductoStock(false);setNuevoProductoStockForm({
      nombre:"",
      codigo:"",
      precio:"",
      categoria:"",
      stock_minimo:"",
      cantidad_inicial:"",
      concepto_inicial:"COMPRA",
      observacion_inicial:"",
      ubicacion_inicial:"",
    });
    await cargarExistenciasInventario();alert(
      `Producto creado en ${
        nuevoProductoStockForm.ubicacion_inicial ||
        jornadaActiva?.punto_nombre ||
        "PRINCIPAL"
      }.`
    );
  }catch(e){alert(e.message||"No se pudo crear el producto")}
};
const abrirMovimientoStock=(producto)=>setMovimientoStock({...producto,concepto:"COMPRA",cantidad:"1",observacion:""});
const confirmarMovimientoStock=async()=>{
  if(!movimientoStock)return;const cantidad=Number(movimientoStock.cantidad||0);
  if(!Number.isInteger(cantidad)||cantidad<=0)return alert("Cantidad inválida.");
  if(!String(movimientoStock.observacion||"").trim())return alert("Observación obligatoria.");
  try{const token=localStorage.getItem("token"),institucionId=obtenerInstitucionActivaId();
    const res=await fetch(`${API_URL}/api/inventario/movimiento`,{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${token}`},body:JSON.stringify({
      institucion_id:Number(institucionId),jornada_id:null,producto_id:Number(movimientoStock.id),
      concepto:movimientoStock.concepto,cantidad,observacion:movimientoStock.observacion.trim()
    })});
    const data=await res.json();if(!res.ok)throw new Error(data.message||"Error registrando movimiento");
    setMovimientoStock(null);await cargarExistenciasInventario();alert(data.message||"Movimiento registrado.");
  }catch(e){alert(e.message||"No se pudo registrar el movimiento")}
};

const verMovimientosStockNuevo = (producto) => {
  setStockTransferencia(null);
  setBajaStock(null);
  setStockDetalle(producto);
};

const eliminarStockProductoNuevo = (producto) => {
  setStockDetalle(null);
  setStockTransferencia(null);
  setBajaStock({
    ...producto,
    ubicacion: puntoInventarioSeleccionado,
    cantidad:"1",
    motivo_baja:"DAÑO",
    observacion:"",
  });
};

const confirmarBajaStock = async () => {
  if (!bajaStock) return;

  const cantidad = Number(bajaStock.cantidad || 0);
  const observacion = String(bajaStock.observacion || "").trim();

  if (!Number.isInteger(cantidad) || cantidad <= 0) {
    alert("Ingresa una cantidad válida mayor a 0.");
    return;
  }

  if (!observacion) {
    alert("La observación es obligatoria para dar de baja un producto.");
    return;
  }

  try {
    const token = localStorage.getItem("token");
    const institucionId = obtenerInstitucionActivaId();

    const res = await fetch(`${API_URL}/api/inventario/baja`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        institucion_id:Number(institucionId),
        jornada_id:null,
        producto_id:Number(bajaStock.id),
        ubicacion:bajaStock.ubicacion,
        cantidad,
        motivo_baja:bajaStock.motivo_baja||"OTRO",
        observacion,
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || data.error || "No se pudo registrar la baja.");
    }

    setBajaStock(null);
    await Promise.all([cargarProductos(), cargarExistenciasInventario()]);
    alert("Baja registrada correctamente.");
  } catch (error) {
    console.error("Error dando de baja stock:", error);
    alert(error.message || "No se pudo registrar la baja.");
  }
};

const transferirStockProductoNuevo = (producto) => {
  setStockDetalle(null);
  setBajaStock(null);
  setStockTransferencia({
    ...producto,
    ubicacion_origen: puntoInventarioSeleccionado,
    ubicacion_destino: "",
    cantidad: "1",
    observacion: "",
  });
};

const confirmarTransferenciaStock = async () => {
  if (!stockTransferencia) return;

  const cantidad = Number(stockTransferencia.cantidad || 0);
  const origen = String(stockTransferencia.ubicacion_origen || "PRINCIPAL").trim();
  const destino = String(stockTransferencia.ubicacion_destino || "").trim();
  const observacion = String(stockTransferencia.observacion || "").trim();

  if (!Number.isInteger(cantidad) || cantidad <= 0) {
    alert("Ingresa una cantidad válida mayor a 0.");
    return;
  }

  if (!destino) {
    alert("Ingresa el punto destino.");
    return;
  }

  if (origen.toUpperCase() === destino.toUpperCase()) {
    alert("El punto origen y destino deben ser diferentes.");
    return;
  }

  if (!observacion) {
    alert("La observación es obligatoria para realizar la transferencia.");
    return;
  }

  try {
    const token = localStorage.getItem("token");
    const institucionId = obtenerInstitucionActivaId();

    const res = await fetch(`${API_URL}/api/inventario/transferir`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        institucion_id:Number(institucionId),
        jornada_id:null,
        producto_id:Number(stockTransferencia.id),
        ubicacion_origen:origen,
        ubicacion_destino: destino,
        cantidad,
        observacion,
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || data.error || "No se pudo realizar la transferencia.");
    }

    setStockTransferencia(null);
    await Promise.all([cargarProductos(), cargarExistenciasInventario()]);
    alert(
      `Transferencia realizada: ${cantidad} unidad(es) de ${origen} a ${destino}.`
    );
  } catch (error) {
    console.error("Error transfiriendo stock:", error);
    alert(error.message || "No se pudo realizar la transferencia.");
  }
};

useEffect(()=>{
  // Una jornada nunca se reanuda por confianza local.
  // Al abrir/actualizar, se obliga a validar nuevamente al operador.
  // Jornada activa se conserva y se valida contra backend.
},[]);

useEffect(()=>{
  const rol=normalizarRol(usuario?.rol);

  if(
    usuario &&
    institucionActivaId &&
    ["ENCARGADO_LOCAL","CAJERO"].includes(rol)
  ){
    cargarContextoJornada();
    return;
  }

  // Cualquier acceso administrativo debe permanecer libre del modal de jornada.
  if(
    usuario &&
    ["ADMIN","SUPER_ADMIN","AUDITOR"].includes(rol)
  ){
    setMostrarSelectorJornada(false);
    localStorage.removeItem("jornadaActiva");
    setJornadaActiva(null);
    setEstadoOperativoCaja({
      permitido:true,
      estado_operativo:"NO_APLICA",
      requiere_abrir_jornada:false,
      requiere_cerrar_pendiente:false,
      jornada:null,
      message:"",
    });
  }
},[usuario?.id,usuario?.rol,institucionActivaId]);

useEffect(() => {
  if (!usuario || !institucionActivaId || esRolPortal) return;

  // Al iniciar sesión cargamos una vez el inventario compartido.
  // Al entrar a Stock se vuelve a consultar directamente a PostgreSQL.
  if (vista === "inventario" || vista === "ventas") {
    cargarExistenciasInventario();
  }
}, [usuario, institucionActivaId, vista]);

useEffect(() => {
  if (!usuario || esRolPortal) return;

  const refrescarAlVolver = () => {
    if (document.visibilityState !== "visible") return;

    if (vista === "inventario" || vista === "ventas") {
      cargarExistenciasInventario();
    }
  };

  const refrescarAlFoco = () => {
    if (vista === "inventario" || vista === "ventas") {
      cargarExistenciasInventario();
    }
  };

  document.addEventListener("visibilitychange", refrescarAlVolver);
  window.addEventListener("focus", refrescarAlFoco);

  return () => {
    document.removeEventListener("visibilitychange", refrescarAlVolver);
    window.removeEventListener("focus", refrescarAlFoco);
  };
}, [usuario, vista]);

const corregirFormaPagoVenta = async (venta) => {
  if (!["ADMIN", "SUPER_ADMIN"].includes(rolActual)) return;

  const actual = String(venta?.metodo_pago || venta?.metodo_visual || "")
    .trim()
    .toUpperCase();

  if (!["EFECTIVO", "TRANSFERENCIA"].includes(actual)) {
    alert(
      `Esta venta está registrada como ${actual || "otro método"}. ` +
      "Por seguridad, esta herramienta solo corrige EFECTIVO ↔ TRANSFERENCIA."
    );
    return;
  }

  const nuevoMetodo = actual === "EFECTIVO" ? "TRANSFERENCIA" : "EFECTIVO";

  const confirmar = window.confirm(
    `Orden #${venta.id}\n` +
    `Total: ${formatearMoneda(venta.total)}\n\n` +
    `Cambiar forma de pago:\n${actual} → ${nuevoMetodo}\n\n` +
    "Esto NO modifica stock, productos, total, saldo ni crédito."
  );

  if (!confirmar) return;

  try {
    const token = localStorage.getItem("token");
    const institucionId = obtenerInstitucionActivaId();

    const respuesta = await fetch(
      `${API_URL}/api/ventas/${Number(venta.id)}/metodo-pago`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          institucion_id: Number(institucionId),
          metodo_pago: nuevoMetodo,
        }),
      }
    );

    const data = await respuesta.json();

    if (!respuesta.ok) {
      throw new Error(
        data.message || data.error || "No se pudo corregir la forma de pago."
      );
    }

    const jornadaId = Number(data.jornada_id || venta.jornada_id || 0);

    if (jornadaId > 0) {
      try {
        const cierresRes = await fetch(
          `${API_URL}/api/cierres?institucion_id=${Number(institucionId)}`,
          {
            headers: { Authorization: `Bearer ${token}` },
            cache: "no-store",
          }
        );

        const cierresData = await cierresRes.json();

        if (cierresRes.ok && Array.isArray(cierresData)) {
          const cierreRelacionado = cierresData.find(
            (c) => Number(c.jornada_id || 0) === jornadaId
          );

          if (cierreRelacionado?.id) {
            await fetch(
              `${API_URL}/api/cierres/recalcular/${Number(cierreRelacionado.id)}`,
              {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                  institucion_id: Number(institucionId),
                }),
              }
            );
          }
        }
      } catch (errorRecalculo) {
        console.warn(
          "La venta se corrigió, pero falló el recálculo automático del cierre:",
          errorRecalculo
        );
      }
    }

    await cargarVentas();
    await cargarCierres();

    alert(
      `Orden #${venta.id}: forma de pago corregida a ${nuevoMetodo}.` +
      "\nSi pertenecía a un cierre guardado, sus totales fueron recalculados."
    );
  } catch (error) {
    console.error("Error corrigiendo forma de pago:", error);
    alert(error.message || "No se pudo corregir la forma de pago.");
  }
};

const limpiarFormularioVenta = () => {
  setVentaForm({
    alumno_id: "",
    profesor_id: "",
    metodo_pago: "EFECTIVO",
    observacion: "",
  });

  setVentaItems([]);
  setCodigoBarraNuevaOrden("");
  setBusquedaProductoNuevaOrden("");
  setCategoriaNuevaOrden("TODOS");
  setModoNuevaOrden("consumidor_final");
  setTipoUsuarioNuevaOrden("TODOS");
  setBusquedaUsuarioNuevaOrden("");
  setLocalNuevaOrden(jornadaActiva?.punto_nombre || localNuevaOrden || "PRINCIPAL");
  setFechaNuevaOrden(new Date().toISOString().slice(0, 10));
  setEfectivoRecibidoNuevaOrden("");
};

const abrirNuevaOrdenConsumidorFinal = () => {
  // Fuerza una orden realmente nueva, sin conservar el alumno/profesor
  // de la venta anterior ni estados de detalle que puedan bloquear la vista.
  limpiarFormularioVenta();

  setAlumnoDetalle(null);
  setOrdenDetalleAlumno(null);
  setProfesorDetalle(null);

  setVista("ventas");
  setVistaVentasInterna("registrar");
  setModoNuevaOrden("consumidor_final");
  setTipoUsuarioNuevaOrden("TODOS");

  // Volvemos arriba para que la nueva orden aparezca inmediatamente.
  window.requestAnimationFrame(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  });
};

const exportarVentasExcel = () => {
  if (!ventasFiltradas.length) {
    alert("No hay ventas para exportar");
    return;
  }

  const datos = ventasFiltradas.map((v) => ({
    "Orden No": `#${v.id}`,
    "Productos vendidos": Array.isArray(v.items)
      ? v.items.map((item) => `${Number(item.cantidad || 0)} x ${item.producto_nombre || item.nombre || "Producto"}`).join("; ")
      : "",
    Cliente: v.alumno_nombre || "",
    Operador: v.operador_visual || v.operador_nombre || v.operador_correo || "Sistema",
    "Ubicación": normalizarUbicacionFrontend(
      v.ubicacion_visual || v.ubicacion || "PRINCIPAL",
      institucionActivaId
    ),
    "Fecha de Consumo": formatearSoloFecha(v.fecha_base),
    "Fecha de Pago": formatearSoloFecha(v.fecha_base),
    "Fecha de Creación": formatearSoloFecha(v.fecha_base),
    "Hora compra": formatearSoloHora(v.fecha_base),
    Total: Number(v.total || 0),
    Estado: v.estado || "Entregada",
    "Forma Pago": v.metodo_visual || v.metodo_pago || "",
    "Tipo orden": v.tipo_orden || "Normal",
  }));

  const worksheet = XLSX.utils.json_to_sheet(datos);
  worksheet["!cols"] = [
    { wch: 12 },
    { wch: 65 },
    { wch: 30 },
    { wch: 20 },
    { wch: 18 },
    { wch: 16 },
    { wch: 18 },
    { wch: 14 },
    { wch: 12 },
    { wch: 15 },
    { wch: 20 },
    { wch: 15 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Ventas");
  XLSX.writeFile(workbook, "ventas_exportadas.xlsx");
};

  const agregarItemVenta = () => {
    setVentaItems((prev) => [
      ...prev,
      {
        producto_id: "",
        cantidad: "1",
      },
    ]);
  };

  const eliminarItemVenta = (index) => {
  setVentaItems((prev) => prev.filter((_, i) => i !== index));
};

  const actualizarItemVenta = (index, campo, valor) => {
    setVentaItems((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [campo]: valor } : item))
    );
  };

  const handleCambiarAcceso = async (e) => {
    e.preventDefault();
    setMensajeCambiarAcceso("");
    setCargandoCambiarAcceso(true);

    const institucionId = Number(cambiarAccesoForm.institucion_id);
    const correoActual = String(cambiarAccesoForm.correo_actual || "").trim();
    const passwordActual = String(cambiarAccesoForm.password_actual || "");
    const nuevoCorreo = String(cambiarAccesoForm.nuevo_correo || "").trim();
    const nuevaPassword = String(cambiarAccesoForm.nueva_password || "");
    const confirmarPassword = String(
      cambiarAccesoForm.confirmar_password || ""
    );

    if (!institucionId) {
      setMensajeCambiarAcceso("Debes seleccionar una institución");
      setCargandoCambiarAcceso(false);
      return;
    }

    if (
      !correoActual ||
      !passwordActual ||
      !nuevoCorreo ||
      !nuevaPassword ||
      !confirmarPassword
    ) {
      setMensajeCambiarAcceso("Todos los campos son obligatorios");
      setCargandoCambiarAcceso(false);
      return;
    }

    if (nuevaPassword !== confirmarPassword) {
      setMensajeCambiarAcceso(
        "La confirmación de contraseña no coincide"
      );
      setCargandoCambiarAcceso(false);
      return;
    }

    if (nuevaPassword.length < 6) {
      setMensajeCambiarAcceso(
        "La nueva contraseña debe tener al menos 6 caracteres"
      );
      setCargandoCambiarAcceso(false);
      return;
    }

    try {
      const respuesta = await fetch(`${API_URL}/api/auth/cambiar-acceso`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          institucion_id: institucionId,
          correo_actual: correoActual,
          password_actual: passwordActual,
          nuevo_correo: nuevoCorreo,
          nueva_password: nuevaPassword,
          confirmar_password: confirmarPassword,
        }),
      });

      const data = await respuesta.json();

      if (!respuesta.ok) {
        setMensajeCambiarAcceso(
          data.message || data.error || "No se pudo cambiar el acceso"
        );
        return;
      }

      setMensajeCambiarAcceso("Acceso actualizado correctamente");

      setCambiarAccesoForm({
        institucion_id: "",
        correo_actual: "",
        password_actual: "",
        nuevo_correo: "",
        nueva_password: "",
        confirmar_password: "",
      });

      window.setTimeout(() => {
        setMostrarCambiarAcceso(false);
        setMensajeCambiarAcceso("");
      }, 1200);
    } catch (error) {
      console.error("Error cambiando acceso:", error);
      setMensajeCambiarAcceso("No se pudo conectar con el servidor");
    } finally {
      setCargandoCambiarAcceso(false);
    }
  };

  const handleCrearCuenta = async (e) => {
    e.preventDefault();
    setMensajeCrearCuenta("");
    setCargandoCrearCuenta(true);

    if (!crearCuentaForm.institucion_id) {
      setMensajeCrearCuenta("Debes seleccionar una institución");
      setCargandoCrearCuenta(false);
      return;
    }

    if (!crearCuentaForm.nombre.trim()) {
      setMensajeCrearCuenta("Debes ingresar el nombre del usuario");
      setCargandoCrearCuenta(false);
      return;
    }

    if (!crearCuentaForm.correo.trim()) {
      setMensajeCrearCuenta("Debes ingresar el correo");
      setCargandoCrearCuenta(false);
      return;
    }

    if (!crearCuentaForm.password) {
      setMensajeCrearCuenta("Debes ingresar una contraseña");
      setCargandoCrearCuenta(false);
      return;
    }

    if (crearCuentaForm.password !== crearCuentaForm.confirmar_password) {
      setMensajeCrearCuenta("La confirmación de contraseña no coincide");
      setCargandoCrearCuenta(false);
      return;
    }

    try {
      const res = await fetch(`${API_URL}/api/auth/crear-cuenta`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          institucion_id: Number(crearCuentaForm.institucion_id),
          nombre: crearCuentaForm.nombre.trim(),
          correo: crearCuentaForm.correo.trim(),
          password: crearCuentaForm.password,
          confirmar_password: crearCuentaForm.confirmar_password,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setMensajeCrearCuenta(
          data.message || data.error || "No se pudo crear la cuenta"
        );
        return;
      }

      setMensajeCrearCuenta("Cuenta creada correctamente");

      setCrearCuentaForm({
        institucion_id: "",
        nombre: "",
        correo: "",
        password: "",
        confirmar_password: "",
      });

      window.setTimeout(() => {
        setMostrarCrearCuenta(false);
        setMensajeCrearCuenta("");
      }, 1200);
    } catch (error) {
      console.error("Error creando cuenta:", error);
      setMensajeCrearCuenta("No se pudo conectar con el servidor");
    } finally {
      setCargandoCrearCuenta(false);
    }
  };


  const cargarPuntosOperacion=async({tokenForzado=null,institucionForzada=null}={})=>{
    try{
      const token=tokenForzado||localStorage.getItem("token");
      const institucionId=Number(institucionForzada)||obtenerInstitucionActivaId();
      if(!token||!institucionId)return[];
      const res=await fetch(`${API_URL}/api/puntos?institucion_id=${institucionId}&t=${Date.now()}`,{headers:{Authorization:`Bearer ${token}`},cache:"no-store"});
      const data=await res.json(); if(!res.ok)throw new Error(data.message||"Error cargando puntos");
      const lista=Array.isArray(data)?data.filter(p=>p.activo!==false):[];
      setPuntosOperacion(lista);
      const nombres=lista.map(p=>String(p.nombre||"PRINCIPAL").trim().toUpperCase());
      setPuntosInventario(nombres.length?nombres:["PRINCIPAL"]);
      return lista;
    }catch(e){console.error(e);return[]}
  };
  const aplicarJornada=(j)=>{
    if(!j)return;

    const punto=normalizarUbicacionFrontend(
      j.punto_nombre||"PRINCIPAL",
      Number(j?.institucion_id || obtenerInstitucionActivaId())
    );

    const jornadaNormalizada={
      ...j,
      punto_nombre:punto,
    };

    setJornadaActiva(jornadaNormalizada);
    localStorage.setItem(
      "jornadaActiva",
      JSON.stringify(jornadaNormalizada)
    );
    setPuntoInventarioSeleccionado(punto);
    setLocalNuevaOrden(punto);
    setMostrarSelectorJornada(false);
  };
  const volverAlLoginOperativoSinJornada = (mensaje = "") => {
    // Después de cerrar caja volvemos al login operativo, pero conservando
    // institución, ubicación y correo para que abrir la nueva jornada sea rápido.
    let ultimoAcceso = null;

    try {
      ultimoAcceso = JSON.parse(
        localStorage.getItem("ultimoAccesoOperativo") || "null"
      );
    } catch (_error) {
      ultimoAcceso = null;
    }

    localStorage.removeItem("token");
    localStorage.removeItem("usuario");
    localStorage.removeItem("accesoOperativo");
    localStorage.removeItem("jornadaActiva");

    setJornadaActiva(null);
    setMostrarSelectorJornada(false);
    setUsuario(null);

    setVentaItems([]);
    setAlumnoDetalle(null);
    setProfesorDetalle(null);
    setOrdenDetalleAlumno(null);

    setPassword("");

    const institucionRecordada = Number(
      ultimoAcceso?.institucion_id || 0
    );
    const puntoRecordado = Number(
      ultimoAcceso?.punto_id || 0
    );
    const correoRecordado = String(
      ultimoAcceso?.correo || ""
    ).trim();

    if (institucionRecordada) {
      setLoginInstitucionId(String(institucionRecordada));
    }

    if (correoRecordado) {
      setCorreo(correoRecordado);
    } else {
      setCorreo("");
    }

    if (institucionRecordada && puntoRecordado) {
      // Carga los puntos reales de la institución y deja seleccionado
      // automáticamente el mismo BAR/KIOSKO que acaba de cerrar.
      cargarPuntosLoginPublicos(institucionRecordada)
        .then((lista) => {
          const existe = (Array.isArray(lista) ? lista : []).some(
            (punto) => Number(punto?.id) === puntoRecordado
          );

          setLoginPuntoId(
            existe ? String(puntoRecordado) : "ADMIN"
          );
        })
        .catch(() => {
          setLoginPuntoId("ADMIN");
        });
    } else {
      setLoginPuntoId("ADMIN");
    }

    if (mensaje) {
      setMensaje(mensaje);
    }
  };

  const cargarEstadoOperativoCaja=async({
    tokenForzado=null,
    institucionForzada=null,
    usuarioForzado=null,
  }={})=>{
    const u=usuarioForzado||usuario;
    if(!u)return null;

    const libreSinJornadas={
      permitido:true,
      estado_operativo:"OPERATIVA",
      requiere_abrir_jornada:false,
      requiere_cerrar_pendiente:false,
      jornada:null,
      message:"",
      sin_jornadas:true,
    };

    setEstadoOperativoCaja(libreSinJornadas);
    setMostrarSelectorJornada(false);
    setMostrarAbrirJornadaAdmin(false);
    return libreSinJornadas;
  };

  const cargarContextoJornada=async({
    tokenForzado=null,
    institucionForzada=null,
    usuarioForzado=null
  }={})=>{
    const u=usuarioForzado||usuario;
    if(!u)return;

    setMostrarSelectorJornada(false);
    setMostrarAbrirJornadaAdmin(false);
    setJornadaActiva(null);
    try{ localStorage.removeItem("jornadaActiva"); }catch(_error){}

    setEstadoOperativoCaja({
      permitido:true,
      estado_operativo:"OPERATIVA",
      requiere_abrir_jornada:false,
      requiere_cerrar_pendiente:false,
      jornada:null,
      message:"",
      sin_jornadas:true,
    });

    const institucionId=
      Number(institucionForzada)||
      normalizarInstitucionId(u?.institucion_id)||
      obtenerInstitucionActivaId();

    try{
      const acceso=JSON.parse(
        localStorage.getItem("accesoOperativo")||"null"
      );

      if(
        acceso?.punto_id &&
        Number(acceso?.institucion_id||0)===Number(institucionId)
      ){
        const puntos=await cargarPuntosOperacion({
          tokenForzado:tokenForzado||localStorage.getItem("token"),
          institucionForzada:institucionId,
        });

        const elegido=(Array.isArray(puntos)?puntos:[]).find(
          (p)=>Number(p.id)===Number(acceso.punto_id)
        );

        if(elegido?.nombre){
          const nombre=normalizarUbicacionFrontend(
            elegido.nombre,
            institucionId
          );
          setPuntoInventarioSeleccionado(nombre);
          setLocalNuevaOrden(nombre);
        }
      }
    }catch(_error){}
  };
  const obtenerPuntosJornadaDisponibles=(lista=puntosOperacion)=>{
    const activos=(Array.isArray(lista)?lista:[])
      .filter((p)=>p?.activo!==false);

    const puntosReales=activos.filter(
      (p)=>String(p?.nombre||"")
        .trim()
        .toUpperCase()!=="PRINCIPAL"
    );

    // Si la institución ya tiene puntos reales (ej. BAR PRINCIPAL / KIOSKO),
    // PRINCIPAL deja de mostrarse para iniciar jornada.
    // Si una institución solo tiene PRINCIPAL, se conserva como respaldo.
    return puntosReales.length>0
      ? puntosReales
      : activos;
  };

  const abrirJornada=async()=>{
    setMostrarSelectorJornada(false);
    setMostrarAbrirJornadaAdmin(false);
    return;
  };

  const cerrarJornadaOperativa=async()=>{
    return;
  };

  const cargarPuntosLoginPublicos = async (institucionId) => {
    const id = Number(institucionId || 0);

    if (!id) {
      setLoginPuntosOperacion([]);
      setLoginPuntoId("ADMIN");
      return [];
    }

    try {
      setCargandoLoginPuntos(true);

      const respuesta = await fetch(
        `${API_URL}/api/jornadas/puntos-publicos?institucion_id=${id}`,
        { cache: "no-store" }
      );

      const data = await respuesta.json();

      if (!respuesta.ok) {
        throw new Error(data.message || "No se pudieron cargar las ubicaciones");
      }

      const lista = Array.isArray(data) ? data : [];
      setLoginPuntosOperacion(lista);

      // Siempre dejamos ADMINISTRACIÓN como acceso separado.
      // El operador escoge BAR PRINCIPAL / KIOSKO cuando va a trabajar.
      setLoginPuntoId("ADMIN");
      return lista;
    } catch (error) {
      console.error("Error cargando ubicaciones para login:", error);
      setLoginPuntosOperacion([]);
      setLoginPuntoId("ADMIN");
      return [];
    } finally {
      setCargandoLoginPuntos(false);
    }
  };

  const iniciarSesionOperativaPublica = async () => {
    const institucionId = Number(loginInstitucionId || 0);
    const puntoId = Number(loginPuntoId || 0);

    if (!institucionId || !puntoId) {
      throw new Error("Selecciona la institución y la ubicación de trabajo.");
    }

    const respuesta = await fetch(`${API_URL}/api/jornadas/abrir-publica`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        institucion_id: institucionId,
        punto_id: puntoId,
        operador_correo: String(correo || "").trim(),
        operador_password: String(password || ""),
      }),
    });

    const data = await respuesta.json();

    if (!respuesta.ok) {
      throw new Error(data.message || "No se pudo iniciar el acceso operativo");
    }

    if (!data.token || !data.usuario || !data.jornada) {
      throw new Error("El servidor no devolvió la sesión completa del operador.");
    }

    localStorage.setItem("token", data.token);
    localStorage.setItem("usuario", JSON.stringify(data.usuario));

    const puntoLoginSeleccionado =
      (Array.isArray(loginPuntosOperacion) ? loginPuntosOperacion : []).find(
        (punto) => Number(punto?.id || 0) === Number(loginPuntoId)
      ) || null;

    const puntoNombreAcceso =
      String(
        data.jornada?.punto_nombre ||
        puntoLoginSeleccionado?.nombre ||
        ""
      ).trim() || null;

    localStorage.setItem(
      "accesoOperativo",
      JSON.stringify({
        punto_id: Number(loginPuntoId),
        punto_nombre: puntoNombreAcceso,
        institucion_id: Number(loginInstitucionId),
      })
    );

    localStorage.setItem(
      "institucionSeleccionadaId",
      String(data.usuario.institucion_id)
    );

    setUsuario(data.usuario);
    setInstitucionSeleccionadaId(
      normalizarInstitucionId(data.usuario.institucion_id)
    );

    aplicarVistaInicialRol(
      data.usuario.rol,
      setVista,
      setVistaVentasInterna
    );

    setOperadorJornadaCorreo(data.usuario.correo || "");
    setOperadorJornadaPassword("");
    setVerPasswordOperadorJornada(false);
    setJornadaActiva(null);
    try{ localStorage.removeItem("jornadaActiva"); }catch(_error){}

    const estadoIngresoOperativo=
      false && data.estado_operativo==="CIERRE_PENDIENTE"
        ? {
            permitido:false,
            estado_operativo:"CIERRE_PENDIENTE",
            requiere_abrir_jornada:false,
            requiere_cerrar_pendiente:true,
            jornada:data.jornada,
            message:
              data.message||
              "Existe una caja pendiente de cierre del día anterior.",
          }
        : {
            permitido:true,
            estado_operativo:"OPERATIVA",
            requiere_abrir_jornada:false,
            requiere_cerrar_pendiente:false,
            jornada:data.jornada,
            message:"Acceso operativo habilitado.",
          };

    setEstadoOperativoCaja(estadoIngresoOperativo);

    if(estadoIngresoOperativo.estado_operativo==="CIERRE_PENDIENTE"){
      setVista("reporte_cierre");
    }

    await cargarPuntosOperacion({
      tokenForzado: data.token,
      institucionForzada: data.usuario.institucion_id,
    });

    await cargarExistenciasInventario({
      ubicacionForzada: data.jornada?.punto_nombre,
    });
  };

  const handleRegistroPortalPadres = async (e) => {
    e.preventDefault();
    setMensajeRegistroPadre("");

    const cedula = String(registroPadrePortal.cedula || "").trim();
    const nombresRegistro = String(registroPadrePortal.nombres || "").trim();
    const apellidosRegistro = String(registroPadrePortal.apellidos || "").trim();
    const correoRegistro = String(registroPadrePortal.correo || "")
      .trim()
      .toLowerCase();
    const passwordRegistro = String(registroPadrePortal.password || "");

    if (!loginInstitucionId) {
      setMensajeRegistroPadre("Debes seleccionar la institución.");
      return;
    }

    if (
      !cedula ||
      !nombresRegistro ||
      !apellidosRegistro ||
      !correoRegistro ||
      !passwordRegistro
    ) {
      setMensajeRegistroPadre(
        "Cédula, nombres, apellidos, correo y contraseña son obligatorios."
      );
      return;
    }

    if (passwordRegistro.length < 8) {
      setMensajeRegistroPadre(
        "La contraseña debe tener al menos 8 caracteres."
      );
      return;
    }

    if (
      passwordRegistro !==
      String(registroPadrePortal.confirmar_password || "")
    ) {
      setMensajeRegistroPadre("La confirmación de contraseña no coincide.");
      return;
    }

    try {
      setCargandoRegistroPadre(true);

      const res = await fetch(
        `${API_URL}/api/portal/registro/crear-cuenta`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            institucion_id: Number(loginInstitucionId),
            cedula,
            nombres: nombresRegistro,
            apellidos: apellidosRegistro,
            correo: correoRegistro,
            password: passwordRegistro,
          }),
        }
      );

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || "No se pudo crear la cuenta.");
      }

      setCorreo(cedula);
      setPassword("");
      setRegistroPadrePortal({
        cedula: "",
        nombres: "",
        apellidos: "",
        correo: "",
        password: "",
        confirmar_password: "",
      });
      setMostrarRegistroPadrePortal(false);
      setMensaje(
        data.message ||
          "Cuenta creada correctamente. Ingresa con tu cédula y contraseña."
      );
    } catch (error) {
      setMensajeRegistroPadre(
        error.message || "No se pudo crear la cuenta del Portal."
      );
    } finally {
      setCargandoRegistroPadre(false);
    }
  };

  const handleRecuperarAccesoPortalPadres = async (e) => {
    e.preventDefault();
    setMensajeRecuperarAccesoPadre("");

    const cedula = String(recuperarAccesoPadre.cedula || "").trim();
    const correoVerificacion = String(
      recuperarAccesoPadre.correo_verificacion || ""
    )
      .trim()
      .toLowerCase();
    const nuevoCorreo = String(
      recuperarAccesoPadre.nuevo_correo || ""
    )
      .trim()
      .toLowerCase();
    const nuevaPassword = String(
      recuperarAccesoPadre.nueva_password || ""
    );
    const confirmarPassword = String(
      recuperarAccesoPadre.confirmar_password || ""
    );

    if (!loginInstitucionId) {
      setMensajeRecuperarAccesoPadre("Debes seleccionar la institución.");
      return;
    }

    if (
      !cedula ||
      !correoVerificacion ||
      !nuevaPassword ||
      !confirmarPassword
    ) {
      setMensajeRecuperarAccesoPadre(
        "Completa cédula, correo registrado y la nueva contraseña."
      );
      return;
    }

    if (nuevaPassword.length < 8) {
      setMensajeRecuperarAccesoPadre(
        "La nueva contraseña debe tener al menos 8 caracteres."
      );
      return;
    }

    if (nuevaPassword !== confirmarPassword) {
      setMensajeRecuperarAccesoPadre(
        "La confirmación de contraseña no coincide."
      );
      return;
    }

    try {
      setCargandoRecuperarAccesoPadre(true);

      const res = await fetch(
        `${API_URL}/api/portal/recuperar-acceso-padre`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            institucion_id: Number(loginInstitucionId),
            cedula,
            correo_verificacion: correoVerificacion,
            nuevo_correo: nuevoCorreo || null,
            nueva_password: nuevaPassword,
            confirmar_password: confirmarPassword,
          }),
        }
      );

      const data = await res.json();

      if (!res.ok) {
        throw new Error(
          data.message || "No se pudo recuperar el acceso."
        );
      }

      setCorreo(cedula);
      setPassword("");
      setRecuperarAccesoPadre({
        cedula: "",
        correo_verificacion: "",
        nuevo_correo: "",
        nueva_password: "",
        confirmar_password: "",
      });
      setMostrarRecuperarAccesoPadre(false);
      setMensaje(
        data.message ||
          "Acceso actualizado. Ya puedes ingresar con tu cédula."
      );
    } catch (error) {
      setMensajeRecuperarAccesoPadre(
        error.message || "No se pudo recuperar el acceso."
      );
    } finally {
      setCargandoRecuperarAccesoPadre(false);
    }
  };

  const handleLoginPortalPadres = async (e) => {
    e.preventDefault();
    setMensaje("");
    setCargando(true);

    if (!loginInstitucionId) {
      setMensaje("Debes seleccionar la institución.");
      setCargando(false);
      return;
    }

    if (!correo.trim() || !password) {
      setMensaje("Cédula/correo y contraseña son obligatorios.");
      setCargando(false);
      return;
    }

    try {
      const res = await fetch(`${API_URL}/api/portal/login-padre`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identificador: String(correo || "").trim(),
          password,
          institucion_id: Number(loginInstitucionId),
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setMensaje(data.message || "No se pudo iniciar sesión.");
        return;
      }

      const rolIngreso = normalizarRol(data.usuario?.rol);

      if (!["PADRE", "ESTUDIANTE"].includes(rolIngreso)) {
        setMensaje(
          "Este acceso es exclusivo para padres, representantes y estudiantes."
        );
        return;
      }

      localStorage.removeItem("accesoOperativo");
      localStorage.removeItem("jornadaActiva");
      localStorage.setItem("token", data.token);
      localStorage.setItem("usuario", JSON.stringify(data.usuario));
      localStorage.setItem(
        "institucionSeleccionadaId",
        String(data.usuario?.institucion_id || loginInstitucionId)
      );

      setJornadaActiva(null);
      setUsuario(data.usuario);
      setInstitucionSeleccionadaId(
        normalizarInstitucionId(
          data.usuario?.institucion_id || loginInstitucionId
        )
      );
      aplicarVistaInicialRol(
        rolIngreso,
        setVista,
        setVistaVentasInterna
      );
      setMensaje("");
    } catch (error) {
      console.error("Error ingresando al Portal Padres:", error);
      setMensaje("No se pudo conectar con el servidor.");
    } finally {
      setCargando(false);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setMensaje("");
    setCargando(true);

    if (!loginInstitucionId) {
      setMensaje("Debes seleccionar una institución");
      setCargando(false);
      return;
    }

    if (!correo.trim() || !password) {
      setMensaje("Correo y contraseña son obligatorios");
      setCargando(false);
      return;
    }

    try {
      // BAR / BAR PRINCIPAL / KIOSKO entran directamente con sus propias
      // credenciales y habilitan su ubicación sin usar jornadas.
      if (loginPuntoId && loginPuntoId !== "ADMIN") {
        await iniciarSesionOperativaPublica();
        setMensaje("");
        return;
      }

      // ADMINISTRACIÓN conserva el login normal y no abre una jornada.
      const res = await fetch(`${API_URL}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
  correo,
  password,
  institucion_id: Number(loginInstitucionId),
}),
      });

      const data = await res.json();

      if (!res.ok) {
        setMensaje(data.message || "Error al iniciar sesión");
        return;
      }

      localStorage.setItem("token", data.token);
      localStorage.setItem("usuario", JSON.stringify(data.usuario));
      setUsuario(data.usuario);

      const institucionIdLogin =
  Number(loginInstitucionId) ||
  normalizarInstitucionId(data.usuario?.institucion_id);

if (institucionIdLogin) {
  localStorage.setItem(
    "institucionSeleccionadaId",
    String(institucionIdLogin)
  );
  setInstitucionSeleccionadaId(institucionIdLogin);
} else {
  localStorage.removeItem("institucionSeleccionadaId");
  setInstitucionSeleccionadaId(null);
}

      setCuentaForm((prev) => ({
        ...prev,
        correo: data.usuario?.correo || "",
      }));

      aplicarVistaInicialRol(data.usuario?.rol,setVista,setVistaVentasInterna);

      if (["ADMIN","SUPER_ADMIN","AUDITOR"].includes(normalizarRol(data.usuario?.rol))) {
        // Acceso administrativo: NO abre ni recupera jornada operativa.
        setMostrarSelectorJornada(false);
        localStorage.removeItem("jornadaActiva");
        setJornadaActiva(null);
        await cargarPuntosOperacion({
          tokenForzado:data.token,
          institucionForzada:institucionIdLogin,
        });
        setEstadoOperativoCaja({
          permitido:true,
          estado_operativo:"NO_APLICA",
          requiere_abrir_jornada:false,
          requiere_cerrar_pendiente:false,
          jornada:null,
          message:"",
        });
      } else {
        // Solo ENCARGADO_LOCAL y CAJERO quedan sujetos a la caja operativa.
        await cargarContextoJornada({
          tokenForzado:data.token,
          institucionForzada:institucionIdLogin,
          usuarioForzado:data.usuario
        });
      }

      setMensaje("");
    } catch (error) {
      console.error("Error login:", error);
      setMensaje(error?.message || "No se pudo conectar con el servidor");
    } finally {
      setCargando(false);
    }
  };

  useEffect(()=>{
    if(!usuario||!institucionActivaId||esRolPortal)return;

    const rol=normalizarRol(usuario?.rol);
    if(!["ENCARGADO_LOCAL","CAJERO"].includes(rol))return;

    let cancelado=false;

    const revisar=async()=>{
      if(cancelado)return;
      await cargarEstadoOperativoCaja();
    };

    const alVolver=()=>{
      if(document.visibilityState==="visible"){
        revisar();
      }
    };

    revisar();

    const intervalo=window.setInterval(revisar,60000);
    window.addEventListener("focus",revisar);
    document.addEventListener("visibilitychange",alVolver);

    return()=>{
      cancelado=true;
      window.clearInterval(intervalo);
      window.removeEventListener("focus",revisar);
      document.removeEventListener("visibilitychange",alVolver);
    };
  },[
    usuario?.id,
    usuario?.rol,
    institucionActivaId,
  ]);


  const cargarResumen = async () => {
    try {
      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();

      if (!token || !institucionId) return;

      const res = await fetch(
        `${API_URL}/api/reportes/ventas-resumen?institucion_id=${institucionId}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      const data = await res.json();

      if (res.ok) {
        setResumen(data);
      } else {
        setResumen(null);
      }
    } catch (error) {
      console.error("Error cargando resumen:", error);
      setResumen(null);
    }
  };

  const cargarProductos = async () => {
  try {
    const token = localStorage.getItem("token");
    const institucionId = obtenerInstitucionActivaId();

    if (!token || !institucionId) {
      setProductos([]);
      return;
    }

    const res = await fetch(
      `${API_URL}/api/productos?institucion_id=${institucionId}&t=${Date.now()}`,
      {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      }
    );

    const data = await res.json();

    if (!res.ok) {
      console.error("Error backend productos:", data);
      setProductos([]);
      return;
    }

    const listaProductos = Array.isArray(data)
      ? data
      : Array.isArray(data.productos)
      ? data.productos
      : [];

    setProductos(listaProductos);
  } catch (error) {
    console.error("Error cargando productos:", error);
    setProductos([]);
  }
};

  const cargarAlumnos = async () => {
  try {
    const token = localStorage.getItem("token");
    const institucionId = obtenerInstitucionActivaId();

    if (!token || !institucionId) return;

    const res = await fetch(
      `${API_URL}/api/alumnos?institucion_id=${institucionId}`,
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    );

    const data = await res.json();

    // 🔵 DEBUG
    console.log("institucionId:", institucionId);
    console.log("respuesta alumnos:", data);

    if (res.ok) {
      setAlumnos(Array.isArray(data) ? data : []);
    } else {
      setAlumnos([]);
    }
  } catch (error) {
    console.error("Error cargando alumnos:", error);
    setAlumnos([]);
  }
};


  const normalizarEncabezadoImportacion = (valor) =>
    String(valor ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");

  const obtenerCampoImportado = (fila, aliases, valorDefecto = "") => {
    for (const alias of aliases) {
      const clave = normalizarEncabezadoImportacion(alias);
      if (
        Object.prototype.hasOwnProperty.call(fila || {}, clave) &&
        String(fila?.[clave] ?? "").trim() !== ""
      ) {
        return String(fila[clave] ?? "").trim();
      }
    }
    return valorDefecto;
  };

  const dividirNombreCompletoImportado = (valor) => {
    const partes = String(valor || "")
      .trim()
      .split(/\s+/)
      .filter(Boolean);

    if (!partes.length) return { nombres: "", apellidos: "" };
    if (partes.length === 1) return { nombres: partes[0], apellidos: "-" };
    if (partes.length === 2) {
      return { nombres: partes[0], apellidos: partes[1] };
    }
    if (partes.length === 3) {
      return {
        nombres: partes.slice(0, 1).join(" "),
        apellidos: partes.slice(1).join(" "),
      };
    }

    const mitad = Math.ceil(partes.length / 2);
    return {
      nombres: partes.slice(0, mitad).join(" "),
      apellidos: partes.slice(mitad).join(" "),
    };
  };

  const descargarExcelPlantilla = (nombreArchivo, hoja, encabezados, ejemplo) => {
    const datos = [encabezados, ejemplo];
    const worksheet = XLSX.utils.aoa_to_sheet(datos);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, hoja);
    XLSX.writeFile(workbook, nombreArchivo);
  };

  const descargarPlantillaAlumnos = () => {
    descargarExcelPlantilla(
      "plantilla_alumnos.xlsx",
      "Alumnos",
      ["Cedula", "Codigo", "Nombres", "Apellidos", "Curso", "Paralelo", "Correo", "Estado"],
      ["1723456789", "A001", "Juan", "Perez", "8vo", "A", "juan@correo.com", "ACTIVO"]
    );
  };

  const descargarPlantillaProfesores = () => {
    descargarExcelPlantilla(
      "plantilla_profesores.xlsx",
      "Profesores",
      ["Cedula", "Codigo", "Nombres", "Apellidos", "Correo", "Telefono", "Estado"],
      ["0912345678", "P001", "Maria", "Lopez", "maria@correo.com", "0999999999", "ACTIVO"]
    );
  };

  const leerArchivoImportacion = (archivo) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (evento) => {
        try {
          const workbook = XLSX.read(evento.target.result, { type: "array" });
          const nombreHoja = workbook.SheetNames[0];
          if (!nombreHoja) throw new Error("El archivo no contiene hojas");
          const filas = XLSX.utils.sheet_to_json(workbook.Sheets[nombreHoja], {
            defval: "",
            raw: false,
          });
          resolve(filas);
        } catch (error) {
          reject(error);
        }
      };
      reader.onerror = () => reject(new Error("No se pudo leer el archivo"));
      reader.readAsArrayBuffer(archivo);
    });

  const normalizarFilaImportada = (fila) => {
    const normalizada = {};
    Object.entries(fila || {}).forEach(([clave, valor]) => {
      normalizada[normalizarEncabezadoImportacion(clave)] = String(valor ?? "").trim();
    });
    return normalizada;
  };

  const estadoImportadoActivo = (valor) => {
    const texto = String(valor || "ACTIVO").trim().toUpperCase();
    return !["INACTIVO", "INACTIVA", "FALSE", "0", "NO"].includes(texto);
  };

  const importarAlumnosArchivo = async (event) => {
    const archivo = event.target.files?.[0];
    event.target.value = "";
    if (!archivo) return;

    try {
      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();
      if (!token || !institucionId) {
        alert("Sesión o institución no válida");
        return;
      }

      const filas = (await leerArchivoImportacion(archivo)).map(normalizarFilaImportada);
      if (!filas.length) {
        alert("El archivo no contiene registros");
        return;
      }

      let creados = 0;
      let actualizados = 0;
      let errores = 0;
      const detalleErrores = [];
      const alumnosActuales = Array.isArray(alumnos) ? [...alumnos] : [];

      for (let indice = 0; indice < filas.length; indice += 1) {
        const fila = filas[indice];

        const cedula = obtenerCampoImportado(
          fila,
          [
            "cedula",
            "cédula",
            "cedula_ruc",
            "cedula/ruc",
            "identificacion",
            "identificación",
            "numero_identificacion",
            "nro_identificacion",
            "documento",
            "dni",
            "ci",
          ],
          ""
        );

        const codigo = obtenerCampoImportado(
          fila,
          ["codigo","código","codigo_alumno","codigo_estudiante","matricula","matrícula"],
          ""
        );

        let nombres = obtenerCampoImportado(
          fila,
          ["nombres","nombre","nombres_estudiante","nombre_estudiante","alumno","estudiante"],
          ""
        );

        let apellidos = obtenerCampoImportado(
          fila,
          ["apellidos","apellido","apellidos_estudiante","apellido_estudiante"],
          ""
        );

        if (!apellidos) {
          const nombreCompleto = obtenerCampoImportado(
            fila,
            [
              "nombre_completo",
              "nombres_y_apellidos",
              "nombre_y_apellido",
              "alumno_completo",
              "estudiante_completo",
            ],
            ""
          );

          if (nombreCompleto) {
            const separados = dividirNombreCompletoImportado(nombreCompleto);
            nombres = nombres || separados.nombres;
            apellidos = separados.apellidos;
          }
        }

        if (!cedula || !nombres) {
          errores += 1;
          detalleErrores.push(
            `Fila ${indice + 2}: falta identificación/cédula o nombre`
          );
          continue;
        }

        if (!apellidos) apellidos = "-";

        const existente = alumnosActuales.find((a) =>
          String(obtenerCedulaAlumno(a) || "").trim() === String(cedula).trim()
        );

        const payload = {
          institucion_id: Number(institucionId),
          cedula,
          codigo,
          nombres,
          apellidos,
          curso: obtenerCampoImportado(
            fila,
            ["curso","grado","nivel","anio","año","curso_grado"],
            ""
          ),
          paralelo: obtenerCampoImportado(
            fila,
            ["paralelo","seccion","sección","aula"],
            ""
          ),
          correo: obtenerCampoImportado(
            fila,
            ["correo","email","e_mail","mail","correo_electronico"],
            ""
          ),
          saldo: existente ? Number(existente.saldo || 0) : 0,
          activo: estadoImportadoActivo(
            obtenerCampoImportado(fila,["estado","activo","status"],"ACTIVO")
          ),
        };

        try {
          const respuesta = await fetch(
            existente ? `${API_URL}/api/alumnos/${existente.id}` : `${API_URL}/api/alumnos`,
            {
              method: existente ? "PUT" : "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify(payload),
            }
          );
          const data = await respuesta.json();
          if (!respuesta.ok) throw new Error(data.message || "Error guardando alumno");
          if (existente) actualizados += 1;
          else {
            creados += 1;
            alumnosActuales.push(data);
          }
        } catch (error) {
          errores += 1;
          detalleErrores.push(`Fila ${indice + 2}: ${error.message}`);
        }
      }

      await cargarAlumnos();
      alert(
        `Importación de alumnos finalizada.\n\nNuevos: ${creados}\nActualizados: ${actualizados}\nErrores: ${errores}` +
          (detalleErrores.length ? `\n\nPrimeros errores:\n${detalleErrores.slice(0, 8).join("\n")}` : "")
      );
    } catch (error) {
      console.error("Error importando alumnos:", error);
      alert(`No se pudo importar alumnos: ${error.message}`);
    }
  };

  const importarProfesoresArchivo = async (event) => {
    const archivo = event.target.files?.[0];
    event.target.value = "";
    if (!archivo) return;

    try {
      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();
      if (!token || !institucionId) {
        alert("Sesión o institución no válida");
        return;
      }

      const filas = (await leerArchivoImportacion(archivo)).map(normalizarFilaImportada);
      if (!filas.length) {
        alert("El archivo no contiene registros");
        return;
      }

      let creados = 0;
      let actualizados = 0;
      let errores = 0;
      const detalleErrores = [];
      const profesoresActuales = Array.isArray(profesores) ? [...profesores] : [];

      for (let indice = 0; indice < filas.length; indice += 1) {
        const fila = filas[indice];

        const cedula = obtenerCampoImportado(
          fila,
          [
            "cedula",
            "cédula",
            "cedula_ruc",
            "cedula/ruc",
            "identificacion",
            "identificación",
            "numero_identificacion",
            "documento",
            "dni",
            "ci",
          ],
          ""
        );

        let nombres = obtenerCampoImportado(
          fila,
          ["nombres","nombre","nombres_profesor","nombre_profesor","docente","profesor"],
          ""
        );

        let apellidos = obtenerCampoImportado(
          fila,
          ["apellidos","apellido","apellidos_profesor","apellido_profesor"],
          ""
        );

        if (!apellidos) {
          const nombreCompleto = obtenerCampoImportado(
            fila,
            [
              "nombre_completo",
              "nombres_y_apellidos",
              "nombre_y_apellido",
              "profesor_completo",
              "docente_completo",
            ],
            ""
          );

          if (nombreCompleto) {
            const separados = dividirNombreCompletoImportado(nombreCompleto);
            nombres = nombres || separados.nombres;
            apellidos = separados.apellidos;
          }
        }

        if (!cedula || !nombres) {
          errores += 1;
          detalleErrores.push(
            `Fila ${indice + 2}: falta identificación/cédula o nombre`
          );
          continue;
        }

        if (!apellidos) apellidos = "-";

        const existente = profesoresActuales.find((p) =>
          String(p.cedula || "").trim() === String(cedula).trim()
        );

        const payload = {
          institucion_id: Number(institucionId),
          cedula,
          codigo: obtenerCampoImportado(
            fila,
            ["codigo","código","codigo_profesor","codigo_docente"],
            ""
          ),
          nombres,
          apellidos,
          email: obtenerCampoImportado(
            fila,
            ["correo","email","e_mail","mail","correo_electronico"],
            ""
          ),
          telefono: obtenerCampoImportado(
            fila,
            ["telefono","teléfono","celular","movil","móvil","telefono_celular"],
            ""
          ),
          saldo: existente ? Number(existente.saldo || existente.credito || 0) : 0,
          es_profesor: true,
          activo: estadoImportadoActivo(
            obtenerCampoImportado(fila,["estado","activo","status"],"ACTIVO")
          ),
        };

        try {
          const respuesta = await fetch(
            existente ? `${API_URL}/api/profesores/${existente.id}` : `${API_URL}/api/profesores`,
            {
              method: existente ? "PUT" : "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify(payload),
            }
          );
          const data = await respuesta.json();
          if (!respuesta.ok) throw new Error(data.message || "Error guardando profesor");
          if (existente) actualizados += 1;
          else {
            creados += 1;
            profesoresActuales.push(data);
          }
        } catch (error) {
          errores += 1;
          detalleErrores.push(`Fila ${indice + 2}: ${error.message}`);
        }
      }

      await cargarProfesores();
      alert(
        `Importación de profesores finalizada.\n\nNuevos: ${creados}\nActualizados: ${actualizados}\nErrores: ${errores}` +
          (detalleErrores.length ? `\n\nPrimeros errores:\n${detalleErrores.slice(0, 8).join("\n")}` : "")
      );
    } catch (error) {
      console.error("Error importando profesores:", error);
      alert(`No se pudo importar profesores: ${error.message}`);
    }
  };


  const exportarProfesoresExcel = () => {
    if (!profesoresFiltrados.length) {
      alert("No hay profesores para exportar.");
      return;
    }

    const filas = profesoresFiltrados.map((p) => ({
      ID: p.id || "",
      Nombre: p.nombres || "",
      Apellido: p.apellidos || "",
      "Es profesor": p.es_profesor ? "Sí" : "No",
      "Cédula/Ruc": p.cedula || "",
      Email: p.email || "",
      Código: p.codigo || "",
      Teléfono: p.telefono || "",
      Crédito: Number(p.credito || p.saldo || 0),
      Estado: p.activo !== false ? "Activo" : "Inactivo",
    }));

    const ws = XLSX.utils.json_to_sheet(filas);

    ws["!cols"] = [
      { wch: 8 },
      { wch: 22 },
      { wch: 22 },
      { wch: 14 },
      { wch: 18 },
      { wch: 30 },
      { wch: 14 },
      { wch: 18 },
      { wch: 14 },
      { wch: 14 },
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Profesores");
    XLSX.writeFile(wb, "profesores.xlsx");
  };

  const exportarProfesoresPdf = () => {
    if (!profesoresFiltrados.length) {
      alert("No hay profesores para exportar.");
      return;
    }

    const limpiarPdf = (valor) =>
      String(valor ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^\x20-\x7E]/g, "")
        .replace(/[()\\]/g, (m) => `\\${m}`);

    const cortar = (valor, maximo) =>
      String(valor ?? "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, maximo);

    const lineas = [
      "POS NUBE - LISTADO DE PROFESORES",
      `Institucion: ${institucionActiva?.nombre || "POS NUBE"}`,
      `Generado: ${new Date().toLocaleString("es-EC")}`,
      `Filtro: ${filtroProfesores || "todos"}`,
      "------------------------------------------------------------------------------------------------",
      "ID   Nombre              Apellido            Cedula/Ruc        Codigo       Credito     Estado",
      "------------------------------------------------------------------------------------------------",
    ];

    profesoresFiltrados.forEach((p) => {
      lineas.push(
        [
          String(p.id || "").padEnd(4, " "),
          cortar(p.nombres || "-", 18).padEnd(18, " "),
          cortar(p.apellidos || "-", 18).padEnd(18, " "),
          cortar(p.cedula || "-", 16).padEnd(16, " "),
          cortar(p.codigo || "-", 12).padEnd(12, " "),
          formatearMoneda(p.credito || p.saldo || 0).padStart(10, " "),
          (p.activo !== false ? "Activo" : "Inactivo").padStart(10, " "),
        ].join(" ")
      );

      if (p.email || p.telefono) {
        lineas.push(
          `     Email: ${cortar(p.email || "-", 34)} | Telefono: ${cortar(
            p.telefono || "-",
            18
          )}`
        );
      }
    });

    lineas.push(
      "------------------------------------------------------------------------------------------------"
    );
    lineas.push(`TOTAL PROFESORES: ${profesoresFiltrados.length}`);

    const pageWidth = 792;
    const pageHeight = 612;
    const marginLeft = 30;
    const startY = 575;
    const lineHeight = 11;
    const linesPerPage = 46;
    const paginas = [];

    for (let i = 0; i < lineas.length; i += linesPerPage) {
      paginas.push(lineas.slice(i, i + linesPerPage));
    }

    const objetos = [];
    const agregarObjeto = (contenido) => {
      objetos.push(contenido);
      return objetos.length;
    };

    const fontObj = agregarObjeto(
      "<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>"
    );

    const pageRefs = [];

    paginas.forEach((lineasPagina) => {
      let stream = "BT\n/F1 8 Tf\n";
      let y = startY;

      lineasPagina.forEach((linea) => {
        stream += `1 0 0 1 ${marginLeft} ${y} Tm (${limpiarPdf(
          linea
        )}) Tj\n`;
        y -= lineHeight;
      });

      stream += "ET";

      const streamObj = agregarObjeto(
        `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`
      );

      const pageObj = agregarObjeto(
        `<< /Type /Page /Parent 0 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] ` +
          `/Resources << /Font << /F1 ${fontObj} 0 R >> >> ` +
          `/Contents ${streamObj} 0 R >>`
      );

      pageRefs.push(pageObj);
    });

    const pagesObj = agregarObjeto(
      `<< /Type /Pages /Kids [${pageRefs
        .map((n) => `${n} 0 R`)
        .join(" ")}] /Count ${pageRefs.length} >>`
    );

    pageRefs.forEach((pageObj) => {
      objetos[pageObj - 1] = objetos[pageObj - 1].replace(
        "/Parent 0 0 R",
        `/Parent ${pagesObj} 0 R`
      );
    });

    const catalogObj = agregarObjeto(
      `<< /Type /Catalog /Pages ${pagesObj} 0 R >>`
    );

    let pdf = "%PDF-1.4\n";
    const offsets = [0];

    objetos.forEach((objeto, index) => {
      offsets.push(pdf.length);
      pdf += `${index + 1} 0 obj\n${objeto}\nendobj\n`;
    });

    const xrefOffset = pdf.length;
    pdf += `xref\n0 ${objetos.length + 1}\n`;
    pdf += "0000000000 65535 f \n";

    offsets.slice(1).forEach((offset) => {
      pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
    });

    pdf +=
      `trailer\n<< /Size ${objetos.length + 1} /Root ${catalogObj} 0 R >>\n` +
      `startxref\n${xrefOffset}\n%%EOF`;

    const blob = new Blob([pdf], { type: "application/pdf" });
    const url = window.URL.createObjectURL(blob);
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = "profesores.pdf";

    document.body.appendChild(enlace);
    enlace.click();
    document.body.removeChild(enlace);
    window.URL.revokeObjectURL(url);
  };

  const limpiarFormularioProfesor = () => {
    setProfesorForm({
      cedula: "",
      nombres: "",
      apellidos: "",
      email: "",
      codigo: "",
      telefono: "",
      saldo: "",
      es_profesor: true,
    });
    setEditandoProfesorId(null);
  };

  const cargarCreditosProfesores = async (profesorId = "") => {
    // Los cajeros conservan recargas operativas sin acceso al historial contable.
    // Administradores y encargados pueden consultar el seguimiento.
    if (!puedeConsultarCuentasProfesores) {
      setCreditosProfesores([]);
      return;
    }
    try {
      setCargandoCreditosProfesores(true);

      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();

      if (!token || !institucionId) {
        setCreditosProfesores([]);
        return;
      }

      const params = new URLSearchParams({
        institucion_id: String(institucionId),
      });

      if (profesorId) {
        params.set("profesor_id", String(profesorId));
      }

      if (creditosProfesoresFiltros.fecha_inicio) {
        params.set(
          "fecha_inicio",
          creditosProfesoresFiltros.fecha_inicio
        );
      }

      if (creditosProfesoresFiltros.fecha_fin) {
        params.set(
          "fecha_fin",
          creditosProfesoresFiltros.fecha_fin
        );
      }

      const res = await fetch(
        `${API_URL}/api/profesores/creditos/historial?${params.toString()}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await res.json();

      if (!res.ok) {
        throw new Error(
          data.message || "No se pudo cargar el historial"
        );
      }

      setCreditosProfesores(Array.isArray(data) ? data : []);

      if (profesorId) {
        await cargarProfesores();
      }
    } catch (error) {
      console.error("Error cargando créditos de profesores:", error);
      setCreditosProfesores([]);
      alert(
        error.message ||
          "No se pudo cargar el historial de créditos del profesor."
      );
    } finally {
      setCargandoCreditosProfesores(false);
    }
  };


  const crearIdCruceRol = () =>
    `rol_${Date.now()}_${Math.random().toString(36).slice(2, 14)}`;

  const abrirCruceRol = () => {
    if (!["ADMIN", "SUPER_ADMIN"].includes(rolActual) || !profesorDetalle?.id) return;
    setMostrarCruceRol(true);
    setFechaCorteCruceRol("");
    setReferenciaCruceRol("");
    setObservacionCruceRol("");
    setConsumosCruceRol([]);
    setSeleccionCruceRol([]);
    setSolicitudCruceRol(crearIdCruceRol());
  };

  const consultarCruceRol = async () => {
    if (!profesorDetalle?.id || !fechaCorteCruceRol) {
      alert("Selecciona primero la fecha de corte del rol de pagos.");
      return;
    }
    try {
      setCargandoCruceRol(true);
      setSeleccionCruceRol([]);
      setConsumosCruceRol([]);
      const params = new URLSearchParams({
        institucion_id: String(obtenerInstitucionActivaId()),
        fecha_corte: fechaCorteCruceRol,
      });
      const resp = await fetch(`${API_URL}/api/profesores/${profesorDetalle.id}/cruce-rol/preview?${params}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.message || "No se pudo consultar el rol.");
      setConsumosCruceRol(Array.isArray(data.consumos) ? data.consumos : []);
    } catch (e) { alert(e.message); }
    finally {setCargandoCruceRol(false);}
  };

  const confirmarCruceRol = async () => {
    if (guardandoCruceRol) return;
    if (!seleccionCruceRol.length || !referenciaCruceRol.trim()) {
      alert("Selecciona las órdenes y escribe una referencia de nómina.");
      return;
    }
    const elegidos=consumosCruceRol.filter(x=>seleccionCruceRol.includes(Number(x.id)));
    const total=elegidos.reduce((s,x)=>s+Math.round(Number(x.saldo_pendiente||0)*100),0)/100;
    if (!window.confirm(`¿Confirmas que estas ${elegidos.length} órdenes YA fueron descontadas en el rol?\nTotal: ${formatearMoneda(total)}\nEsta conciliación no recibe dinero ni cambia cierres.`)) return;
    try {
      setGuardandoCruceRol(true);
      const resp=await fetch(`${API_URL}/api/profesores/${profesorDetalle.id}/cruce-rol`,{
        method:"POST",
        headers:{"Content-Type":"application/json",Authorization:`Bearer ${localStorage.getItem("token")}`},
        body:JSON.stringify({institucion_id:obtenerInstitucionActivaId(),
          fecha_corte:fechaCorteCruceRol, consumo_ids:seleccionCruceRol,
          referencia_rol:referenciaCruceRol.trim(),observacion:observacionCruceRol.trim(),
          request_id:solicitudCruceRol}),
      });
      const data=await resp.json();
      if(!resp.ok) throw new Error(data.message || "No se pudo confirmar el cruce.");
      if(data.profesor) setProfesorDetalle(data.profesor);
      await cargarCreditosProfesores(profesorDetalle.id);
      await cargarProfesores();
      setMostrarCruceRol(false);
      setConsumosCruceRol([]);
      setSeleccionCruceRol([]);
      alert(`Cruce #${data.cruce_id} registrado por ${formatearMoneda(data.monto)}. Deuda restante: ${formatearMoneda(data.cuentas_por_pagar)}.`);
    } catch(e) {
      alert(e.message || "El cruce no fue confirmado.");
      // Conservar request_id para impedir duplicación si hubo error de red.
    } finally {setGuardandoCruceRol(false);}
  };

  const abrirModalRecargaProfesor = () => {
    if (!profesorDetalle?.id) {
      alert("Selecciona un profesor.");
      return;
    }

    setRecargaProfesorForm({
      monto: "",
      metodo_pago: "EFECTIVO",
      numero_comprobante: "",
                  observacion: "",
    });
    setMostrarModalRecargaProfesor(true);
  };

  const cerrarModalRecargaProfesor = () => {
    if (guardandoRecargaProfesor) return;
    setMostrarModalRecargaProfesor(false);
    setRecargaProfesorForm({
      monto: "",
      metodo_pago: "EFECTIVO",
      numero_comprobante: "",
                  observacion: "",
    });
  };

  const recargarEfectivoProfesorRapido = async () => {
    if (!profesorDetalle?.id) {
      alert("Selecciona un profesor.");
      return;
    }

    const valorIngresado = window.prompt(
      `Pago en efectivo para ${profesorDetalle.nombres || ""} ${
        profesorDetalle.apellidos || ""
      }\n\nIngresa el monto a pagar:`,
      ""
    );

    if (valorIngresado === null) return;

    const monto = Number(
      String(valorIngresado).replace(",", ".").trim()
    );

    if (!Number.isFinite(monto) || monto <= 0) {
      alert("Ingresa un monto válido mayor que cero.");
      return;
    }

    try {
      setGuardandoRecargaProfesor(true);

      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();

      if (!token || !institucionId) {
        alert("Sesión o institución no válida.");
        return;
      }

      // Toda recarga del profesor pasa por /recargas para pagar primero
      // credito_utilizado (FIFO) y acreditar solo el excedente al saldo.
      const res = await fetch(
        `${API_URL}/api/profesores/${profesorDetalle.id}/recargas`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            institucion_id: Number(institucionId),
            monto,
            metodo_pago: "EFECTIVO",
            numero_comprobante: null,
            banco: null,
            cuenta_bancaria_id: null,
            comercio: "POS NUBE",
            observacion: "Recarga en efectivo",
          }),
        }
      );

      let data = {};
      try {
        data = await res.json();
      } catch {
        data = {};
      }

      if (!res.ok) {
        throw new Error(
          data.message ||
            data.error ||
            `No se pudo registrar el pago. Código ${res.status}`
        );
      }

      if (data.profesor) {
        setProfesorDetalle(data.profesor);

        setProfesores((prev) =>
          prev.map((profesor) =>
            Number(profesor.id) === Number(data.profesor.id)
              ? data.profesor
              : profesor
          )
        );
      } else {
        // Fallback visual si el backend no devuelve profesor completo.
        setProfesorDetalle((prev) =>
          prev
            ? {
                ...prev,
                saldo: Number(prev.saldo || 0) + monto,
                credito: Number(prev.saldo || prev.credito || 0) + monto,
              }
            : prev
        );
      }

      // Actualizar historial sin bloquear el éxito de la recarga.
      try {
        await cargarCreditosProfesores(profesorDetalle.id);
      } catch (errorHistorial) {
        console.warn(
          "La recarga se realizó, pero no se pudo refrescar el historial:",
          errorHistorial
        );
      }

      alert(
        `Pago en efectivo registrado correctamente.\nMonto: ${formatearMoneda(
          monto
        )}`
      );
    } catch (error) {
      console.error("Error realizando recarga rápida del profesor:", error);
      alert(error.message || "No se pudo registrar el pago.");
    } finally {
      setGuardandoRecargaProfesor(false);
    }
  };

  const registrarRecargaProfesor = async (e) => {
    e.preventDefault();

    if (!profesorDetalle?.id) {
      alert("Selecciona un profesor.");
      return;
    }

    const monto = Number(recargaProfesorForm.monto || 0);

    if (!Number.isFinite(monto) || monto <= 0) {
      alert("Ingresa un monto válido mayor que cero.");
      return;
    }

    if (recargaProfesorForm.metodo_pago === "TRANSFERENCIA") {
      if (!String(recargaProfesorForm.fecha_transferencia || "").trim()) {
        alert("Ingresa la fecha en que se realizó la transferencia.");
        return;
      }

      if (!String(recargaProfesorForm.numero_comprobante || "").trim()) {
        alert("Ingresa el número de comprobante de la transferencia.");
        return;
      }
    }

    if (recargaProfesorForm.metodo_pago === "ROL_DE_PAGOS") {
      if (!["ADMIN", "SUPER_ADMIN"].includes(rolActual)) {
        alert("Solo ADMIN puede registrar cruces por rol de pagos.");
        return;
      }

      const deudaActualProfesor = Math.max(
        0,
        Number(
          profesorDetalle?.cuentas_por_pagar ??
            profesorDetalle?.credito_utilizado ??
            0
        )
      );

      if (deudaActualProfesor <= 0) {
        alert("Este profesor/empleado no tiene cuentas por pagar pendientes.");
        return;
      }

      if (monto > deudaActualProfesor + 0.000001) {
        alert(
          `El valor por rol de pagos no puede superar la cuenta pendiente de ${formatearMoneda(
            deudaActualProfesor
          )}.`
        );
        return;
      }
    }

    try {
      setGuardandoRecargaProfesor(true);

      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();

      /*
       * IMPORTANTE:
       * Toda recarga del profesor, tanto EFECTIVO como TRANSFERENCIA,
       * debe pasar por /recargas porque esa ruta aplica primero el pago
       * contra credito_utilizado (FIFO) y solo manda el excedente a saldo.
       *
       * Antes, EFECTIVO usaba /creditos y por eso sumaba saldo sin bajar
       * la deuda de crédito.
       */
      const urlRecargaProfesor =
        `${API_URL}/api/profesores/${profesorDetalle.id}/recargas`;

      const metodoPagoProfesor = recargaProfesorForm.metodo_pago;

      const payloadRecargaProfesor = {
        institucion_id: Number(institucionId),
        monto,
        metodo_pago: metodoPagoProfesor,
        numero_comprobante:
          recargaProfesorForm.metodo_pago === "TRANSFERENCIA"
            ? String(
                recargaProfesorForm.numero_comprobante || ""
              ).trim()
            : null,
        fecha_transferencia:
          recargaProfesorForm.metodo_pago === "TRANSFERENCIA"
            ? String(recargaProfesorForm.fecha_transferencia || "").trim()
            : null,
        comercio: "POS NUBE",
        observacion:
          recargaProfesorForm.observacion ||
          (recargaProfesorForm.metodo_pago === "EFECTIVO"
            ? "Recarga en efectivo"
            : recargaProfesorForm.metodo_pago === "TRANSFERENCIA"
            ? "Recarga por transferencia"
            : "Cruce de cuenta por pagar mediante rol de pagos"),
      };

      const res = await fetch(urlRecargaProfesor, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payloadRecargaProfesor),
      });

      const data = await leerRespuestaOperacionMonetaria(
        res,
        "Pago de cuenta del profesor"
      );

      if (!res.ok) {
        throw new Error(
          data.message || data.error || "No se pudo registrar el pago"
        );
      }

      if (data.profesor) {
        setProfesorDetalle(data.profesor);
        setProfesores((prev) =>
          prev.map((profesor) =>
            Number(profesor.id) === Number(data.profesor.id)
              ? data.profesor
              : profesor
          )
        );
      }

      setRecargaProfesorForm({
        monto: "",
        metodo_pago: "EFECTIVO",
        numero_comprobante: "",
      fecha_transferencia: "",
      observacion: "",
      });

      await cargarCreditosProfesores(profesorDetalle.id);
      await cargarProfesores();
      setMostrarModalRecargaProfesor(false);

      const aplicadoCredito = Number(
        data.aplicado_credito || data.aplicado_cuentas_por_pagar || 0
      );
      const excedenteSaldo = Number(data.excedente_saldo || 0);

      if (metodoPagoProfesor === "ROL_DE_PAGOS") {
        alert(
          `Cruce por rol de pagos registrado correctamente.\n` +
            `Aplicado a cuenta por pagar: ${formatearMoneda(aplicadoCredito)}\n` +
            `Saldo pendiente: ${formatearMoneda(data.cuentas_por_pagar || 0)}`
        );
      } else if (aplicadoCredito > 0) {
        alert(
          `Pago registrado correctamente.\n` +
            `Aplicado a deuda de crédito: ${formatearMoneda(aplicadoCredito)}\n` +
            `Excedente a saldo: ${formatearMoneda(excedenteSaldo)}`
        );
      } else {
        alert(
          `Pago registrado correctamente.\n` +
            `Saldo acreditado: ${formatearMoneda(excedenteSaldo)}`
        );
      }
    } catch (error) {
      console.error("Error registrando pago del profesor:", error);
      alert(error.message || "No se pudo registrar el pago.");
    } finally {
      setGuardandoRecargaProfesor(false);
    }
  };

  const actualizarCreditoProfesor = async (
    accion = "HABILITAR"
  ) => {
    if (!profesorDetalle?.id) return;

    if (!["ADMIN", "SUPER_ADMIN"].includes(rolActual)) {
      alert(
        "Solo un administrador puede autorizar cambios de crédito."
      );
      return;
    }

    if (!creditoProfesorAdminPassword) {
      alert("Ingresa la contraseña del administrador.");
      return;
    }

    if (accion === "GUARDAR_LIMITE") {
      const limite = Number(creditoProfesorLimite);

      if (!Number.isFinite(limite) || limite <= 0) {
        alert("Ingresa un límite de crédito mayor a 0.");
        return;
      }
    }

    try {
      setGuardandoAutorizacionCreditoProfesor(true);

      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();

      const response = await fetch(
        `${API_URL}/api/profesores/${profesorDetalle.id}/credito-habilitado`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            institucion_id: Number(institucionId),
            accion_credito: accion,
            credito_habilitado:
              accion !== "DESHABILITAR",
            limite_credito:
              accion === "GUARDAR_LIMITE"
                ? Number(creditoProfesorLimite)
                : Number(profesorDetalle?.limite_credito || 0),
            admin_password: creditoProfesorAdminPassword,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message ||
          "No se pudo actualizar la autorización de crédito"
        );
      }

      setProfesorDetalle(data.profesor);

      setProfesores((prev) =>
        prev.map((p) =>
          Number(p.id) === Number(data.profesor.id)
            ? data.profesor
            : p
        )
      );

      setCreditoProfesorLimite(
        String(Number(data.profesor?.limite_credito || 0))
      );
      setCreditoProfesorAdminPassword("");

      alert(data.message);
    } catch (error) {
      console.error(
        "Error actualizando permiso de crédito:",
        error
      );
      alert(
        error.message ||
        "No se pudo actualizar el permiso de crédito"
      );
    } finally {
      setGuardandoAutorizacionCreditoProfesor(false);
    }
  };

  const registrarCreditoProfesor = async (e) => {
    e.preventDefault();

    if (!profesorDetalle?.id) {
      alert("Selecciona un profesor.");
      return;
    }

    if (profesorDetalle.credito_habilitado !== true) {
      alert(
        "El crédito del profesor está inhabilitado. Un administrador debe autorizarlo con su contraseña."
      );
      return;
    }

    const monto = Number(creditoProfesorForm.monto);

    if (!Number.isFinite(monto) || monto <= 0) {
      alert("Ingresa un monto válido mayor que cero.");
      return;
    }

    try {
      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();

      const res = await fetch(
        `${API_URL}/api/profesores/${profesorDetalle.id}/creditos`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            institucion_id: institucionId,
            tipo: creditoProfesorForm.tipo,
            monto,
            comercio:
              creditoProfesorForm.comercio || "POS NUBE",
            observacion: creditoProfesorForm.observacion,
          }),
        }
      );

      const data = await res.json();

      if (!res.ok) {
        throw new Error(
          data.message || data.error || "No se pudo registrar"
        );
      }

      setProfesorDetalle(data.profesor);
      setProfesores((prev) =>
        prev.map((profesor) =>
          Number(profesor.id) === Number(data.profesor.id)
            ? data.profesor
            : profesor
        )
      );

      setCreditoProfesorForm({
        tipo: "AJUSTE_POSITIVO",
        monto: "",
        comercio: "POS NUBE",
        observacion: "",
      });

      await cargarCreditosProfesores(profesorDetalle.id);
      alert("Movimiento de crédito registrado correctamente.");
    } catch (error) {
      console.error("Error registrando crédito:", error);
      alert(error.message || "No se pudo registrar el movimiento.");
    }
  };

  const anularCreditoProfesor = async (movimiento) => {
    const tipo = String(movimiento?.tipo || "").trim().toUpperCase();
    const ventaId = Number(movimiento?.venta_id || 0);

    /*
     * Un movimiento CONSUMO de profesor proviene de una venta real.
     * Para anular la orden usamos la ruta oficial de eliminación de ventas,
     * porque esa ruta ya revierte stock, saldo a favor y cuenta por pagar
     * dentro de una sola transacción. Así evitamos dejar movimientos huérfanos.
     */
    // La consulta se habilita para ENCARGADO_LOCAL, pero la anulación
    // de ventas desde el historial contable sigue reservada a administradores.
    if (!esAdminCuentasProfesores) {
      alert("Solo ADMIN o SUPER_ADMIN pueden anular órdenes desde cuentas por pagar.");
      return;
    }

    if (tipo !== "CONSUMO" || !ventaId) {
      alert(
        "Este movimiento no corresponde a una orden de venta identificable. " +
        "Para proteger los saldos históricos no se eliminará desde esta pantalla."
      );
      return;
    }

    const confirmado = window.confirm(
      `¿Eliminar la orden #${ventaId} de este profesor?\n\n` +
      "El sistema revertirá el stock y corregirá automáticamente el saldo/cuenta por pagar relacionados."
    );

    if (!confirmado) return;

    try {
      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();

      const res = await fetch(
        `${API_URL}/api/ventas/eliminar-seleccionadas`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            institucion_id: Number(institucionId),
            ids: [ventaId],
          }),
        }
      );

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(
          data.message ||
          data.error ||
          "No se pudo eliminar la orden del profesor."
        );
      }

      await Promise.all([
        cargarVentas(),
        cargarProductos(),
        cargarProfesores(),
      ]);

      await cargarCreditosProfesores(profesorDetalle?.id || "");

      const profesorActualizado = profesores.find(
        (p) => Number(p.id) === Number(profesorDetalle?.id)
      );

      if (profesorActualizado) {
        setProfesorDetalle(profesorActualizado);
      }

      alert(`Orden #${ventaId} eliminada correctamente.`);
    } catch (error) {
      console.error("Error eliminando orden del profesor:", error);
      alert(
        error.message ||
        "No se pudo eliminar la orden del profesor."
      );
    }
  };

  const exportarCreditosProfesores = () => {
    const lista = creditosProfesoresFiltrados;

    if (!lista.length) {
      alert("No hay movimientos de crédito para exportar.");
      return;
    }

    const encabezados = [
      "Profesor",
      "Cédula",
      "Comercio",
      "Usuario que hizo el pago",
      "Tipo",
      "Monto",
      "Saldo anterior",
      "Cuenta pendiente",
      "Fecha",
      "Estado",
      "Observación",
    ];

    const filas = lista.map((movimiento) => [
      `${movimiento.nombres || ""} ${
        movimiento.apellidos || ""
      }`.trim(),
      movimiento.cedula || "",
      movimiento.comercio || "POS NUBE",
      movimiento.usuario_nombre ||
        movimiento.usuario_correo ||
        "Sistema",
      movimiento.tipo || "",
      Number(movimiento.monto || 0).toFixed(2),
      Number(movimiento.saldo_anterior || 0).toFixed(2),
      Number(movimiento.saldo_nuevo || 0).toFixed(2),
      formatearFechaHora(movimiento.created_at),
      movimiento.estado || "",
      movimiento.observacion || "",
    ]);

    const contenido = [encabezados, ...filas]
      .map((fila) =>
        fila
          .map((valor) =>
            `"${String(valor ?? "").replace(/"/g, '""')}"`
          )
          .join(",")
      )
      .join("\\n");

    const blob = new Blob(["\\ufeff" + contenido], {
      type: "text/csv;charset=utf-8;",
    });

    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `creditos_profesores_${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  };

  // EXPORTACIONES SOLO LECTURA - CUENTAS POR PAGAR DE PROFESORES.
  // Se genera exactamente el contenido de la vista elegida, sin modificar
  // saldos, ventas, cobros ni el historial de otras instituciones.
  const exportarVistaCuentasProfesor = (formato, ordenesDeEsteProfesor = []) => {
    if (!puedeConsultarCuentasProfesores || !profesorDetalle?.id) {
      alert("No tienes autorización para exportar este seguimiento.");
      return;
    }

    const institucionId = Number(obtenerInstitucionActivaId() || 0);
    const profesorId = Number(profesorDetalle.id || 0);
    if (!institucionId || Number(profesorDetalle.institucion_id) !== institucionId) {
      alert("La institución del profesor no coincide con la sesión actual.");
      return;
    }

    if (cargandoCreditosProfesores && modoCuentasProfesor !== "ordenes_pagadas") {
      alert("Espera a que termine de cargar el historial antes de exportar.");
      return;
    }

    const tipo = modoCuentasProfesor;
    const nombreProfesor = `${profesorDetalle.nombres || ""} ${profesorDetalle.apellidos || ""}`.trim();
    const institucionNombre = INSTITUCIONES.find((i) => Number(i.id) === institucionId)?.nombre || `Institución ${institucionId}`;
    const monedaNumero = (valor) => Number((Number(valor || 0)).toFixed(2));
    const totalDeuda = monedaNumero(profesorDetalle.cuentas_por_pagar ?? profesorDetalle.credito_utilizado ?? 0);
    const pendientesProfesor = consumosProfesorPendientes.filter(
      (m) => Number(m.profesor_id) === profesorId && Number(m.institucion_id) === institucionId
    );
    const historialProfesor = creditosProfesoresFiltrados.filter(
      (m) => Number(m.profesor_id) === profesorId && Number(m.institucion_id) === institucionId
    );
    const ordenesPagadasProfesor = (Array.isArray(ordenesDeEsteProfesor) ? ordenesDeEsteProfesor : [])
      .filter((v) => Number(v.profesor_id) === profesorId &&
        Number(v.institucion_id) === institucionId &&
        String(v.estado || "PAGADA").toUpperCase() !== "PENDIENTE");

    let titulo;
    let encabezados;
    let filas;
    let total = null;
    let nota = "";
    if (tipo === "pendientes") {
      titulo = "Solo pendientes de cobro";
      encabezados = ["Fecha", "Orden ID", "Productos vendidos", "Comercio", "Operador", "Consumo", "Abonado", "Pendiente"];
      filas = pendientesProfesor.map((m) => {
        const monto = monedaNumero(m.monto);
        const pendiente = monedaNumero(m.saldo_pendiente);
        return [formatearFechaHora(m.created_at), m.venta_id || "Sin orden asociada",
          describirProductosConsumoProfesor(m, ordenesDeEsteProfesor),
          m.comercio || "POS NUBE", m.usuario_nombre || m.usuario_correo || "Sistema",
          monto, monedaNumero(Math.max(0, monto - pendiente)), pendiente];
      });
      total = monedaNumero(totalConsumosProfesorPendientes);
      nota = `Deuda registrada en el perfil: ${formatearMoneda(totalDeuda)}. El total identificado debe coincidir con esa deuda.`;
    } else if (tipo === "ordenes_pagadas") {
      titulo = "Órdenes pagadas";
      encabezados = ["Orden ID", "Fecha", "Productos", "Forma de pago", "Estado de orden", "Total"];
      filas = ordenesPagadasProfesor.map((v) => [
        v.id ? `#${v.id}` : "-", formatearFechaHora(v.created_at),
        Array.isArray(v.items) && v.items.length
          ? v.items.map((item) => {
              const nombre = item.producto_nombre || item.nombre || item.descripcion ||
                (item.producto_id ? `Producto #${item.producto_id}` : "Producto");
              return `${Number(item.cantidad || 1)} x ${nombre}`;
            }).join(", ")
          : "Ver orden en la pestaña Órdenes",
        v.metodo_visual || v.metodo_pago || "-", v.estado || "PAGADA", monedaNumero(v.total)
      ]);
      total = monedaNumero(ordenesPagadasProfesor.reduce((n,v) => n + Number(v.total || 0),0));
      nota = "Se usa el mismo criterio de 'Total pagadas' de Órdenes: estado distinto de PENDIENTE. No equivale necesariamente a créditos cobrados.";
    } else if (tipo === "historial") {
      titulo = "Historial completo";
      encabezados = ["Comercio", "Usuario que hizo el pago", "Tipo", "Monto", "Saldo del movimiento (histórico)", "Fecha", "Estado"];
      filas = historialProfesor.map((m) => [
        m.comercio || "POS NUBE", m.usuario_nombre || m.usuario_correo || "Sistema",
        m.tipo || "-", monedaNumero(m.monto), monedaNumero(m.saldo_nuevo),
        formatearFechaHora(m.created_at), m.estado || "ACTIVO"
      ]);
      nota = "Historial de movimientos; incluye consumos, pagos, anulaciones y saldos históricos. No sumar los movimientos como deuda actual.";
    } else {
      alert("Selecciona una vista antes de exportar.");
      return;
    }

    if (!filas.length) {
      alert(`No hay registros en "${titulo}" para exportar.`);
      return;
    }
    const fechaArchivo = obtenerFechaEcuadorISO();
    const nombreArchivo = `profesores_${tipo}_inst${institucionId}_prof${profesorId}_${fechaArchivo}`;
    const encabezadoReporte = [
      ["POS NUBE - CUENTAS POR PAGAR DE PROFESORES"],
      ["Vista", titulo], ["Institución", institucionNombre], ["Profesor", nombreProfesor],
      ["ID profesor", profesorId], ["Fecha de exportación", new Date().toLocaleString("es-EC", {timeZone:"America/Guayaquil"})],
      ["Registros", filas.length],
      ...(total !== null ? [["Total de la vista (USD)", total]] : []),
      ["Nota", nota], []
    ];

    try {
      if (formato === "excel") {
        const hoja = XLSX.utils.aoa_to_sheet([...encabezadoReporte, encabezados, ...filas]);
        hoja["!cols"] = encabezados.map((h, i) => ({ wch: Math.min(60, Math.max(17, h.length + 3, ...filas.map((f) => Math.min(55, String(f[i] ?? "").length + 2)))) }));
        // La metadata anterior ocupa dos columnas y se preserva como lectura.
        const libro = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(libro, hoja, "Reporte");
        XLSX.writeFile(libro, `${nombreArchivo}.xlsx`);
      } else if (formato === "pdf") {
        const ancho = encabezados.length >= 7 ? "landscape" : "landscape";
        const documento = new jsPDF({orientation: ancho, unit: "mm", format: "a4"});
        documento.setFontSize(13);
        documento.text("POS NUBE - Cuentas por pagar de profesores", 12, 14);
        documento.setFontSize(9);
        documento.text(`Vista: ${titulo}`, 12, 21);
        documento.text(`Institución: ${institucionNombre}`, 12, 27);
        documento.text(`Profesor: ${nombreProfesor} (ID ${profesorId})`, 12, 33);
        documento.text(`Registros: ${filas.length}${total === null ? "" : `  |  Total vista: ${formatearMoneda(total)}`}`, 12, 39);
        const notasPdf = documento.splitTextToSize(nota, 270);
        documento.setFontSize(8);
        documento.text(notasPdf, 12, 45);
        autoTable(documento, {
          head: [encabezados],
          body: filas.map((fila) => fila.map((celda) => typeof celda === "number" ? celda.toFixed(2) : String(celda ?? ""))),
          startY: 48 + notasPdf.length * 3.5,
          margin: {left: 10, right: 10, bottom: 13},
          styles: {fontSize: 7, cellPadding: 2, overflow: "linebreak", valign:"top"},
          headStyles: {fillColor: [28, 53, 123]},
          theme: "striped",
          didDrawPage: (data) => {
            documento.setFontSize(8);
            documento.text(`Página ${data.pageNumber}`, documento.internal.pageSize.getWidth() - 30, documento.internal.pageSize.getHeight() - 6);
          }
        });
        documento.save(`${nombreArchivo}.pdf`);
      }
    } catch (error) {
      console.error("Error exportando vista de cuentas por pagar:", error);
      alert("No se pudo generar el archivo. Verifica los datos e inténtalo nuevamente.");
    }
  };

  const cargarProfesores = async () => {
    try {
      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();

      if (!token || !institucionId) {
        setProfesores([]);
        return;
      }

      const res = await fetch(
        `${API_URL}/api/profesores?institucion_id=${institucionId}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await res.json();

      if (!res.ok) {
        console.error("Error backend profesores:", data);
        setProfesores([]);
        return;
      }

      const lista = Array.isArray(data)
        ? data
        : Array.isArray(data.profesores)
        ? data.profesores
        : [];

      setProfesores(lista);

      setProfesorDetalle((detalleActual) => {
        if (!detalleActual) return null;

        return (
          lista.find(
            (profesor) =>
              Number(profesor.id) === Number(detalleActual.id)
          ) || null
        );
      });
    } catch (error) {
      console.error("Error cargando profesores:", error);
      setProfesores([]);
    }
  };

  const cargarHistorialAnteriorProfesor = async (profesor = profesorDetalle) => {
    try {
      const profesorId = Number(profesor?.id || 0);
      const institucionId = obtenerInstitucionActivaId();
      const token = localStorage.getItem("token");

      if (!profesorId || !institucionId || !token) {
        setHistorialAnteriorProfesor([]);
        setMensajeHistorialAnteriorProfesor(
          "No se pudo identificar al profesor o la institución."
        );
        return;
      }

      setCargandoHistorialAnteriorProfesor(true);
      setMensajeHistorialAnteriorProfesor("");

      const respuesta = await fetch(
        `${API_URL}/api/ventas/historial-anterior-profesor/${profesorId}?institucion_id=${Number(institucionId)}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await respuesta.json().catch(() => ({}));

      if (!respuesta.ok) {
        throw new Error(
          data.message ||
            data.error ||
            "No se pudo consultar el historial anterior como alumno."
        );
      }

      const lista = Array.isArray(data.ventas) ? data.ventas : [];
      setHistorialAnteriorProfesor(lista);

      if (lista.length === 0) {
        setMensajeHistorialAnteriorProfesor(
          data.message ||
            "No se encontraron consumos anteriores registrados como alumno con la misma cédula/código."
        );
      }
    } catch (error) {
      console.error("Error consultando historial anterior del profesor:", error);
      setHistorialAnteriorProfesor([]);
      setMensajeHistorialAnteriorProfesor(
        error.message || "No se pudo consultar el historial anterior."
      );
    } finally {
      setCargandoHistorialAnteriorProfesor(false);
    }
  };

  const exportarHistorialAnteriorProfesorExcel = () => {
    if (!Array.isArray(historialAnteriorProfesor) || historialAnteriorProfesor.length === 0) {
      alert("No hay historial anterior para exportar.");
      return;
    }

    const nombreProfesor =
      `${profesorDetalle?.nombres || ""} ${profesorDetalle?.apellidos || ""}`.trim() ||
      "Profesor";

    const filas = historialAnteriorProfesor.map((venta) => ({
      Orden: venta.id || "",
      Fecha: venta.created_at
        ? new Date(venta.created_at).toLocaleString("es-EC", {
            timeZone: "America/Guayaquil",
          })
        : "",
      "Registrado como":
        `${venta.alumno_nombres || ""} ${venta.alumno_apellidos || ""}`.trim() ||
        "Alumno anterior",
      "ID alumno anterior": venta.alumno_id || "",
      Detalles:
        Array.isArray(venta.items) && venta.items.length > 0
          ? venta.items
              .map((item) => {
                const nombre =
                  item.producto_nombre ||
                  item.nombre ||
                  item.descripcion ||
                  (item.producto_id ? `Producto #${item.producto_id}` : "Producto");
                return `${Number(item.cantidad || 1)} x ${nombre}`;
              })
              .join(", ")
          : "Sin detalle",
      Total: Number(venta.total || 0),
      "Forma de pago": venta.metodo_pago || "",
      Punto: venta.ubicacion_visual || venta.ubicacion || "",
    }));

    filas.push({
      Orden: "",
      Fecha: "",
      "Registrado como": "",
      "ID alumno anterior": "",
      Detalles: "TOTAL HISTÓRICO",
      Total: historialAnteriorProfesor.reduce(
        (total, venta) => total + Number(venta.total || 0),
        0
      ),
      "Forma de pago": "",
      Punto: "",
    });

    const ws = XLSX.utils.json_to_sheet(filas);
    ws["!cols"] = [
      { wch: 10 },
      { wch: 22 },
      { wch: 30 },
      { wch: 18 },
      { wch: 48 },
      { wch: 14 },
      { wch: 18 },
      { wch: 18 },
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Historial anterior");

    const nombreArchivo = nombreProfesor
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^A-Za-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");

    XLSX.writeFile(
      wb,
      `historial_anterior_${nombreArchivo || "profesor"}.xlsx`
    );
  };

  const exportarHistorialAnteriorProfesorPdf = () => {
    if (!Array.isArray(historialAnteriorProfesor) || historialAnteriorProfesor.length === 0) {
      alert("No hay historial anterior para exportar.");
      return;
    }

    const nombreProfesor =
      `${profesorDetalle?.nombres || ""} ${profesorDetalle?.apellidos || ""}`.trim() ||
      "Profesor";
    const institucion =
      institucionActiva?.nombre || "Institución";

    const doc = new jsPDF({
      orientation: "landscape",
      unit: "mm",
      format: "a4",
    });

    doc.setFont(undefined, "bold");
    doc.setFontSize(16);
    doc.text("POS NUBE - HISTORIAL ANTERIOR COMO ALUMNO", 14, 16);

    doc.setFont(undefined, "normal");
    doc.setFontSize(10);
    doc.text(`Profesor actual: ${nombreProfesor}`, 14, 23);
    doc.text(`Institución: ${institucion}`, 14, 29);
    doc.text(
      `Cédula/Código actual: ${profesorDetalle?.cedula || profesorDetalle?.codigo || "-"}`,
      14,
      35
    );

    const totalHistorico = historialAnteriorProfesor.reduce(
      (total, venta) => total + Number(venta.total || 0),
      0
    );

    doc.text(
      `Registros anteriores: ${historialAnteriorProfesor.length}   Total histórico: ${formatearMoneda(totalHistorico)}`,
      14,
      41
    );

    const body = historialAnteriorProfesor.map((venta) => [
      `#${venta.id || ""}`,
      venta.created_at
        ? new Date(venta.created_at).toLocaleString("es-EC", {
            timeZone: "America/Guayaquil",
          })
        : "-",
      `${venta.alumno_nombres || ""} ${venta.alumno_apellidos || ""}`.trim() ||
        "Alumno anterior",
      Array.isArray(venta.items) && venta.items.length > 0
        ? venta.items
            .map((item) => {
              const nombre =
                item.producto_nombre ||
                item.nombre ||
                item.descripcion ||
                (item.producto_id ? `Producto #${item.producto_id}` : "Producto");
              return `${Number(item.cantidad || 1)} x ${nombre}`;
            })
            .join(", ")
        : "Sin detalle",
      formatearMoneda(venta.total || 0),
      venta.metodo_pago || "-",
      venta.ubicacion_visual || venta.ubicacion || "-",
    ]);

    autoTable(doc, {
      startY: 47,
      head: [[
        "Orden",
        "Fecha",
        "Registrado como",
        "Detalles",
        "Total",
        "Forma de pago",
        "Punto",
      ]],
      body,
      styles: {
        fontSize: 8,
        cellPadding: 2,
        overflow: "linebreak",
      },
      headStyles: {
        fontStyle: "bold",
      },
      columnStyles: {
        0: { cellWidth: 17 },
        1: { cellWidth: 34 },
        2: { cellWidth: 48 },
        3: { cellWidth: 80 },
        4: { cellWidth: 22 },
        5: { cellWidth: 30 },
        6: { cellWidth: 30 },
      },
      margin: { left: 10, right: 10 },
    });

    const nombreArchivo = nombreProfesor
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^A-Za-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");

    doc.save(`historial_anterior_${nombreArchivo || "profesor"}.pdf`);
  };

  const guardarProfesor = async (e) => {
    e.preventDefault();

    try {
      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();

      if (!token || !institucionId) {
        alert("Sesión o institución no válida");
        return;
      }

      const saldoNumero = Number(profesorForm.saldo || 0);

      if (Number.isNaN(saldoNumero) || saldoNumero < 0) {
        alert("El crédito debe ser un número válido mayor o igual a 0.");
        return;
      }

      const payload = {
        institucion_id: Number(institucionId),
        cedula: profesorForm.cedula.trim(),
        nombres: profesorForm.nombres.trim(),
        apellidos: profesorForm.apellidos.trim(),
        email: profesorForm.email.trim(),
        codigo: profesorForm.codigo.trim(),
        telefono: profesorForm.telefono.trim(),
        saldo: saldoNumero,
        es_profesor: profesorForm.es_profesor !== false,
      };

      const url = editandoProfesorId
        ? `${API_URL}/api/profesores/${editandoProfesorId}`
        : `${API_URL}/api/profesores`;

      const res = await fetch(url, {
        method: editandoProfesorId ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        alert(
          data.message ||
            (editandoProfesorId
              ? "No se pudo actualizar el profesor"
              : "No se pudo crear el profesor")
        );
        return;
      }

      limpiarFormularioProfesor();
      setMostrarFormularioProfesor(false);
      await cargarProfesores();

      alert(
        editandoProfesorId
          ? "Profesor actualizado correctamente"
          : "Profesor creado correctamente"
      );
    } catch (error) {
      console.error("Error guardando profesor:", error);
      alert("No se pudo guardar el profesor");
    }
  };

  const desactivarProfesor = async (profesor) => {
    const confirmado = window.confirm(
      `¿Deseas desactivar al profesor ${profesor.nombres || ""} ${
        profesor.apellidos || ""
      }?`
    );

    if (!confirmado) return;

    try {
      const token = localStorage.getItem("token");

      const res = await fetch(
        `${API_URL}/api/profesores/${profesor.id}/desactivar`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await res.json();

      if (!res.ok) {
        alert(data.message || "No se pudo desactivar el profesor");
        return;
      }

      if (
        profesorDetalle &&
        Number(profesorDetalle.id) === Number(profesor.id)
      ) {
        setProfesorDetalle(null);
      }

      await cargarProfesores();
      alert("Profesor desactivado correctamente");
    } catch (error) {
      console.error("Error desactivando profesor:", error);
      alert("No se pudo desactivar el profesor");
    }
  };

  const reactivarProfesor = async (profesor) => {
    try {
      const token = localStorage.getItem("token");

      const res = await fetch(
        `${API_URL}/api/profesores/${profesor.id}/reactivar`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await res.json();

      if (!res.ok) {
        alert(data.message || "No se pudo reactivar el profesor");
        return;
      }

      await cargarProfesores();
      alert("Profesor reactivado correctamente");
    } catch (error) {
      console.error("Error reactivando profesor:", error);
      alert("No se pudo reactivar el profesor");
    }
  };

  const cargarRecargas = async () => {
    try {
      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();

      if (!token || !institucionId) return;

      const respuesta = await fetch(
        `${API_URL}/api/recargas?institucion_id=${institucionId}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      const data = await respuesta.json().catch(() => []);

      if (!respuesta.ok) {
        console.error("No se pudo cargar el historial de recargas:", data);
        setRecargas([]);
        return;
      }

      const lista = Array.isArray(data)
        ? data.map((r) => {
            const idOriginal = String(r.id || "");
            const origen = String(r.origen_registro || "ALUMNO").toUpperCase();

            let idVisual = idOriginal;

            // El backend unificado ya devuelve A-### para alumnos
            // y P-### para profesores. Si llega un id numérico antiguo,
            // se le agrega el prefijo según su origen.
            if (!/^[AP]-\d+$/i.test(idOriginal)) {
              const prefijo = origen === "PROFESOR" ? "P" : "A";
              idVisual = `${prefijo}-${r.registro_id || r.id}`;
            }

            return {
              ...r,
              id: idVisual,
              registro_id: Number(r.registro_id || String(idVisual).split("-")[1] || 0),
              origen_registro: origen,
            };
          })
        : [];

      setRecargas(
        lista.sort((a, b) => {
          const fa = new Date(a.created_at || 0).getTime();
          const fb = new Date(b.created_at || 0).getTime();
          if (fb !== fa) return fb - fa;
          return Number(b.registro_id || 0) - Number(a.registro_id || 0);
        })
      );
    } catch (error) {
      console.error("Error cargando historial unificado de recargas:", error);
      setRecargas([]);
    }
  };

  const cargarCuentasBancarias = async () => {
    try {
      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();

      if (!token || !institucionId) {
        setCuentasBancarias([]);
        return;
      }

      const res = await fetch(
        `${API_URL}/api/configuracion/cuentas-bancarias?institucion_id=${institucionId}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await res.json();

      setCuentasBancarias(
        res.ok && Array.isArray(data) ? data : []
      );
    } catch (error) {
      console.error("Error cargando cuentas bancarias:", error);
      setCuentasBancarias([]);
    }
  };

  const cargarOperadoresVentas = async () => {
    try {
      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();

      if (!token || !institucionId) {
        setOperadoresVentasRegistrados([]);
        return [];
      }

      const res = await fetch(
        `${API_URL}/api/ventas/operadores?institucion_id=${institucionId}`,
        {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        }
      );

      const data = await res.json();

      if (!res.ok) {
        console.error("Error backend operadores ventas:", data);
        setOperadoresVentasRegistrados([]);
        return [];
      }

      const lista = Array.isArray(data) ? data : [];
      setOperadoresVentasRegistrados(lista);
      return lista;
    } catch (error) {
      console.error("Error cargando operadores ventas:", error);
      setOperadoresVentasRegistrados([]);
      return [];
    }
  };

  const cargarVentas = async () => {
    try {
      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();

      if (!token || !institucionId) return;

      const res = await fetch(
        `${API_URL}/api/ventas?institucion_id=${institucionId}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      const data = await res.json();

      if (res.ok) {
        setVentas(Array.isArray(data) ? data : []);
      } else {
        setVentas([]);
      }
    } catch (error) {
      console.error("Error cargando ventas:", error);
      setVentas([]);
    }
  };

  useEffect(() => {
    if (
      vista === "ventas" &&
      vistaVentasInterna === "consultar" &&
      ["ADMIN", "SUPER_ADMIN"].includes(rolActual)
    ) {
      cargarPuntosOperacion();
      cargarOperadoresVentas();
    }
  }, [
    vista,
    vistaVentasInterna,
    institucionActivaId,
    rolActual,
  ]);

  const obtenerVentasParaReporteProductos = (filtros) => {
    let lista = [...ventasEnriquecidas];

    if (filtros.fecha_inicio) {
      lista = lista.filter((venta) => {
        const fecha = formatearFechaInput(venta.fecha_base);
        return fecha && fecha >= filtros.fecha_inicio;
      });
    }

    if (filtros.fecha_fin) {
      lista = lista.filter((venta) => {
        const fecha = formatearFechaInput(venta.fecha_base);
        return fecha && fecha <= filtros.fecha_fin;
      });
    }

    if (filtros.operador) {
      lista = lista.filter(
        (venta) =>
          String(venta.operador_visual || "") ===
          String(filtros.operador)
      );
    }

    if (filtros.ubicacion) {
      const ubicacionFiltro = String(filtros.ubicacion || "")
        .trim()
        .toUpperCase();

      lista = lista.filter((venta) => {
        const ubicacionVenta = normalizarUbicacionFrontend(
          venta.ubicacion_visual || venta.ubicacion || "PRINCIPAL",
          institucionActivaId
        );

        return ubicacionVenta === ubicacionFiltro;
      });
    }

    if (filtros.metodo_pago) {
      const metodoFiltro = String(filtros.metodo_pago || "")
        .trim()
        .toUpperCase();

      lista = lista.filter(
        (venta) =>
          String(venta.metodo_pago || "")
            .trim()
            .toUpperCase() === metodoFiltro
      );
    }

    return lista;
  };

  const formatearFormaPagoProducto = (valor) => {
    const metodo = String(valor || "").trim().toUpperCase();

    if (metodo === "CREDITO_PROFESOR") return "CUENTA POR PAGAR";
    if (metodo === "CREDITO") return "CRÉDITO";
    if (metodo === "TRANSFERENCIA") return "TRANSFERENCIA";
    if (metodo === "EFECTIVO") return "EFECTIVO";
    if (metodo === "SALDO") return "SALDO";
    if (metodo === "TARJETA") return "TARJETA";

    return metodo || "-";
  };

  const construirResumenProductosVendidos = (listaVentas) => {
    const mapa = {};

    listaVentas.forEach((venta) => {
      const items = Array.isArray(venta.items) ? venta.items : [];
      const formaPago = formatearFormaPagoProducto(venta.metodo_pago);

      items.forEach((item) => {
        const productoId =
          item.producto_id ||
          item.id ||
          item.codigo ||
          item.nombre ||
          "producto";

        /*
         * El mismo producto puede venderse con distintas formas de pago.
         * Por eso la agrupación usa PRODUCTO + FORMA DE PAGO.
         * Así no se mezclan, por ejemplo, hamburguesas pagadas en efectivo
         * con hamburguesas pagadas por transferencia.
         */
        const clave = `${String(productoId)}__${formaPago}`;

        const nombre =
          item.producto_nombre ||
          item.nombre ||
          item.descripcion ||
          "Producto";

        if (!mapa[clave]) {
          mapa[clave] = {
            id: clave,
            producto_id: item.producto_id || item.id || null,
            nombre,
            codigo:
              item.codigo ||
              item.producto_codigo ||
              item.producto_id ||
              "-",
            categoria: item.categoria || "-",
            descripcion:
              item.descripcion ||
              item.producto_nombre ||
              item.nombre ||
              "-",
            forma_pago: formaPago,
            cantidad: 0,
            total: 0,
          };
        }

        mapa[clave].cantidad += Number(item.cantidad || 0);
        mapa[clave].total += Number(
          item.total ||
            Number(item.cantidad || 0) *
              Number(item.precio_unitario || item.precio || 0)
        );
      });
    });

    return Object.values(mapa);
  };

  const consultarProductos = () => {
    const filtrosConsulta = {
      ...productosFiltros,
      ubicacion: String(productosFiltros.ubicacion || "")
        .trim()
        .toUpperCase(),
    };

    const ventasFiltradasReporte =
      obtenerVentasParaReporteProductos(filtrosConsulta);

    const vendidos =
      construirResumenProductosVendidos(ventasFiltradasReporte);
    // Detalle informativo: reutiliza ventas ya cargadas en memoria.
    // No realiza peticiones adicionales ni modifica el registro de cobros.
    const detalle = ventasFiltradasReporte.flatMap((venta) =>
      (Array.isArray(venta.items) ? venta.items : []).map((item, indice) => ({
        id: `${venta.id || "venta"}-${indice}`,
        venta_id: venta.id || "-",
        fecha: venta.fecha_base,
        operador: venta.operador_visual || "Operador no registrado",
        ubicacion: venta.ubicacion_visual || venta.ubicacion || "-",
        producto: item.producto_nombre || item.nombre || item.descripcion || "Producto",
        codigo: item.codigo || item.producto_codigo || item.producto_id || "-",
        categoria: item.categoria || "-",
        descripcion: item.descripcion || item.producto_nombre || item.nombre || "-",
        forma_pago: formatearFormaPagoProducto(venta.metodo_pago),
        cantidad: Number(item.cantidad || 0),
        total: Number(item.total ?? (Number(item.cantidad || 0) * Number(item.precio_unitario || item.precio || 0))),
      }))
    );
    setDetalleProductosVendidos(
      productosFiltros.comprado === "NO" ? [] : detalle
    );

    if (productosFiltros.comprado === "NO") {
      const idsVendidos = new Set(
        vendidos.map((item) => String(item.producto_id || item.id))
      );

      const noVendidos = productosActivos
        .filter(
          (producto) =>
            !idsVendidos.has(String(producto.id))
        )
        .map((producto) => ({
          id: `no-vendido-${producto.id}`,
          producto_id: producto.id,
          nombre: producto.nombre || "Producto",
          codigo: producto.codigo || producto.id || "-",
          categoria: producto.categoria || "-",
          descripcion: producto.descripcion || "-",
          forma_pago: "-",
          cantidad: 0,
          total: 0,
        }));

      setProductosVendidos(noVendidos);
      return;
    }

    setProductosVendidos(vendidos);
  };

  const consultarProductosPorDia = () => {
    const ventasFiltradasReporte =
      obtenerVentasParaReporteProductos({
        ...productosPorDiaFiltros,
        operador: "",
      });

    const mapa = {};

    ventasFiltradasReporte.forEach((venta) => {
      const items = Array.isArray(venta.items) ? venta.items : [];
      const fecha = venta.fecha_base
        ? new Date(venta.fecha_base)
        : null;
      const dia =
        fecha && !Number.isNaN(fecha.getTime())
          ? fecha.getDay()
          : null;

      items.forEach((item) => {
        const productoId =
          item.producto_id ||
          item.id ||
          item.nombre ||
          "producto";
        const clave = String(productoId);
        const nombre =
          item.producto_nombre ||
          item.nombre ||
          item.descripcion ||
          "Producto";

        if (!mapa[clave]) {
          mapa[clave] = {
            id: clave,
            producto_id: item.producto_id || item.id || null,
            producto: nombre,
            categoria: item.categoria || "-",
            domingo: 0,
            lunes: 0,
            martes: 0,
            miercoles: 0,
            jueves: 0,
            viernes: 0,
            sabado: 0,
          };
        }

        const cantidad = Number(item.cantidad || 0);

        if (dia === 0) mapa[clave].domingo += cantidad;
        if (dia === 1) mapa[clave].lunes += cantidad;
        if (dia === 2) mapa[clave].martes += cantidad;
        if (dia === 3) mapa[clave].miercoles += cantidad;
        if (dia === 4) mapa[clave].jueves += cantidad;
        if (dia === 5) mapa[clave].viernes += cantidad;
        if (dia === 6) mapa[clave].sabado += cantidad;
      });
    });

    let resultado = Object.values(mapa);

    if (productosPorDiaFiltros.comprado === "NO") {
      const idsVendidos = new Set(
        resultado.map((item) =>
          String(item.producto_id || item.id)
        )
      );

      resultado = productosActivos
        .filter(
          (producto) =>
            !idsVendidos.has(String(producto.id))
        )
        .map((producto) => ({
          id: `no-vendido-${producto.id}`,
          producto_id: producto.id,
          producto: producto.nombre || "Producto",
          categoria: producto.categoria || "-",
          domingo: 0,
          lunes: 0,
          martes: 0,
          miercoles: 0,
          jueves: 0,
          viernes: 0,
          sabado: 0,
        }));
    }

    setProductosVendidosPorDia(resultado);
  };

  const descargarCsv = (nombreArchivo, encabezados, filas) => {
    if (!filas.length) {
      alert("No hay información para exportar.");
      return;
    }

    const contenido = [encabezados, ...filas]
      .map((fila) =>
        fila
          .map((valor) =>
            `"${String(valor ?? "").replace(/"/g, '""')}"`
          )
          .join(",")
      )
      .join("\n");

    const blob = new Blob(["\ufeff" + contenido], {
      type: "text/csv;charset=utf-8;",
    });

    const url = window.URL.createObjectURL(blob);
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = nombreArchivo;
    document.body.appendChild(enlace);
    enlace.click();
    document.body.removeChild(enlace);
    window.URL.revokeObjectURL(url);
  };

  // El buscador del resumen tambien filtra el detalle y sus exportaciones.
  // Solo opera sobre datos ya consultados: sin llamadas ni cambios al backend.
  const detalleProductosVendidosFiltrado = useMemo(() => {
    const texto = String(productosFiltros.texto || "").trim().toLowerCase();
    if (!texto) return detalleProductosVendidos;
    return detalleProductosVendidos.filter((fila) =>
      [fila.producto, fila.codigo, fila.categoria, fila.descripcion, fila.forma_pago]
        .some((valor) => String(valor || "").toLowerCase().includes(texto))
    );
  }, [detalleProductosVendidos, productosFiltros.texto]);

  const exportarDetalleProductosVendidos = () => {
    if (!detalleProductosVendidosFiltrado.length) {
      alert("No hay ventas detalladas para exportar. Primero presiona Consultar.");
      return;
    }
    const datos = detalleProductosVendidosFiltrado.map((fila) => ({
      "Orden": fila.venta_id,
      "Fecha": formatearSoloFecha(fila.fecha),
      "Hora": fila.fecha ? new Date(fila.fecha).toLocaleTimeString("es-EC", { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "-",
      "Usuario vendedor": fila.operador,
      "Ubicación": fila.ubicacion,
      "Producto": fila.producto,
      "Código": fila.codigo,
      "Forma de pago": fila.forma_pago,
      "Cantidad": fila.cantidad,
      "Total": fila.total,
    }));
    const hoja = XLSX.utils.json_to_sheet(datos);
    hoja["!cols"] = [12, 15, 13, 28, 20, 30, 14, 20, 12, 15].map((wch) => ({ wch }));
    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, hoja, "Detalle de ventas");
    XLSX.writeFile(libro, `detalle_productos_vendidos_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const exportarDetalleProductosVendidosPdf = () => {
    if (!detalleProductosVendidosFiltrado.length) {
      alert("No hay ventas detalladas para exportar. Primero presiona Consultar.");
      return;
    }
    const documento = new jsPDF({ orientation: "landscape" });
    documento.setFontSize(14);
    documento.text("POS NUBE - DETALLE DE PRODUCTOS VENDIDOS", 14, 15);
    autoTable(documento, {
      startY: 22,
      head: [["Orden", "Fecha", "Hora", "Usuario vendedor", "Ubicación", "Producto", "Pago", "Cant.", "Total"]],
      body: detalleProductosVendidosFiltrado.map((fila) => [
        String(fila.venta_id),
        formatearSoloFecha(fila.fecha),
        fila.fecha ? new Date(fila.fecha).toLocaleTimeString("es-EC", { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "-",
        fila.operador, fila.ubicacion, fila.producto, fila.forma_pago,
        String(fila.cantidad), Number(fila.total).toFixed(2),
      ]),
      styles: { fontSize: 8 },
      margin: { left: 10, right: 10 },
    });
    documento.save(`detalle_productos_vendidos_${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  const exportarProductosVendidos = () => {
    if (!productosVendidos.length) {
      alert("No hay productos vendidos para exportar.");
      return;
    }

    const datos = productosVendidos.map((producto) => ({
      "Nombre": producto.nombre || "",
      "Código": producto.codigo || "",
      "Categoría": producto.categoria || "",
      "Descripción": producto.descripcion || "",
      "Forma de pago": producto.forma_pago || "-",
      "Cantidad": Number(producto.cantidad || 0),
      "Total de ventas": Number(producto.total || 0),
    }));

    const worksheet = XLSX.utils.json_to_sheet(datos);

    worksheet["!cols"] = [
      { wch: 28 },
      { wch: 14 },
      { wch: 22 },
      { wch: 38 },
      { wch: 20 },
      { wch: 12 },
      { wch: 18 },
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      workbook,
      worksheet,
      "Productos vendidos"
    );

    XLSX.writeFile(
      workbook,
      `productos_vendidos_${new Date()
        .toISOString()
        .slice(0, 10)}.xlsx`
    );
  };

  const exportarProductosVendidosPdf = () => {
    if (!productosVendidos.length) {
      alert("No hay productos vendidos para exportar.");
      return;
    }

    const limpiarPdf = (valor) =>
      String(valor ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^\x20-\x7E]/g, "")
        .replace(/[()\\]/g, (m) => `\\${m}`);

    const cortar = (valor, maximo) =>
      String(valor ?? "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, maximo);

    const fechaReporte = new Date().toLocaleString("es-EC");
    const filtrosUsados = [
      productosFiltros.fecha_inicio
        ? `Desde: ${productosFiltros.fecha_inicio}`
        : "",
      productosFiltros.fecha_fin
        ? `Hasta: ${productosFiltros.fecha_fin}`
        : "",
      productosFiltros.operador
        ? `Operador: ${productosFiltros.operador}`
        : "Operador: Todos",
      productosFiltros.ubicacion
        ? `Ubicacion: ${productosFiltros.ubicacion}`
        : "Ubicacion: Todas",
      productosFiltros.metodo_pago
        ? `Forma pago: ${formatearFormaPagoProducto(productosFiltros.metodo_pago)}`
        : "Forma pago: Todas",
      productosFiltros.comprado
        ? `Comprado: ${productosFiltros.comprado}`
        : "Comprado: Todos",
    ]
      .filter(Boolean)
      .join(" | ");

    const lineas = [
      "POS NUBE - REPORTE DE PRODUCTOS VENDIDOS",
      `Institucion: ${institucionActiva?.nombre || "POS NUBE"}`,
      `Generado: ${fechaReporte}`,
      filtrosUsados,
      `Total productos: ${productosVendidos.length}`,
      "----------------------------------------------------------------------------------------------------------------",
      "Nombre                 Codigo       Categoria          Forma pago          Cantidad        Total",
      "----------------------------------------------------------------------------------------------------------------",
    ];

    let totalCantidad = 0;
    let totalVentas = 0;

    productosVendidos.forEach((producto) => {
      const cantidad = Number(producto.cantidad || 0);
      const total = Number(producto.total || 0);

      totalCantidad += cantidad;
      totalVentas += total;

      lineas.push(
        [
          cortar(producto.nombre || "-", 21).padEnd(21, " "),
          cortar(producto.codigo || "-", 12).padEnd(12, " "),
          cortar(producto.categoria || "-", 18).padEnd(18, " "),
          cortar(producto.forma_pago || "-", 18).padEnd(18, " "),
          String(cantidad).padStart(8, " "),
          `$${total.toFixed(2)}`.padStart(12, " "),
        ].join(" ")
      );

      if (producto.descripcion) {
        lineas.push(
          `  Descripcion: ${cortar(producto.descripcion, 75)}`
        );
      }
    });

    lineas.push(
      "----------------------------------------------------------------------------------------------------------------"
    );
    lineas.push(
      `TOTAL CANTIDAD: ${totalCantidad}     TOTAL VENTAS: $${totalVentas.toFixed(2)}`
    );

    const pageWidth = 792;
    const pageHeight = 612;
    const marginLeft = 34;
    const startY = 575;
    const lineHeight = 11;
    const linesPerPage = 46;
    const paginas = [];

    for (let i = 0; i < lineas.length; i += linesPerPage) {
      paginas.push(lineas.slice(i, i + linesPerPage));
    }

    const objetos = [];
    const agregarObjeto = (contenido) => {
      objetos.push(contenido);
      return objetos.length;
    };

    const fontObj = agregarObjeto(
      "<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>"
    );

    const pageRefs = [];

    paginas.forEach((lineasPagina) => {
      let stream = "BT\n/F1 8 Tf\n";
      let y = startY;

      lineasPagina.forEach((linea) => {
        stream += `1 0 0 1 ${marginLeft} ${y} Tm (${limpiarPdf(
          linea
        )}) Tj\n`;
        y -= lineHeight;
      });

      stream += "ET";

      const streamObj = agregarObjeto(
        `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`
      );

      const pageObj = agregarObjeto(
        `<< /Type /Page /Parent 0 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] ` +
          `/Resources << /Font << /F1 ${fontObj} 0 R >> >> ` +
          `/Contents ${streamObj} 0 R >>`
      );

      pageRefs.push(pageObj);
    });

    const pagesObj = agregarObjeto(
      `<< /Type /Pages /Kids [${pageRefs
        .map((n) => `${n} 0 R`)
        .join(" ")}] /Count ${pageRefs.length} >>`
    );

    pageRefs.forEach((pageObj) => {
      objetos[pageObj - 1] = objetos[pageObj - 1].replace(
        "/Parent 0 0 R",
        `/Parent ${pagesObj} 0 R`
      );
    });

    const catalogObj = agregarObjeto(
      `<< /Type /Catalog /Pages ${pagesObj} 0 R >>`
    );

    let pdf = "%PDF-1.4\n";
    const offsets = [0];

    objetos.forEach((objeto, index) => {
      offsets.push(pdf.length);
      pdf += `${index + 1} 0 obj\n${objeto}\nendobj\n`;
    });

    const xrefOffset = pdf.length;
    pdf += `xref\n0 ${objetos.length + 1}\n`;
    pdf += "0000000000 65535 f \n";

    offsets.slice(1).forEach((offset) => {
      pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
    });

    pdf +=
      `trailer\n<< /Size ${objetos.length + 1} /Root ${catalogObj} 0 R >>\n` +
      `startxref\n${xrefOffset}\n%%EOF`;

    const blob = new Blob([pdf], {
      type: "application/pdf",
    });

    const url = window.URL.createObjectURL(blob);
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = `productos_vendidos_${new Date()
      .toISOString()
      .slice(0, 10)}.pdf`;

    document.body.appendChild(enlace);
    enlace.click();
    document.body.removeChild(enlace);
    window.URL.revokeObjectURL(url);
  };

  const exportarProductosVendidosPorDia = () => {
    if (!productosVendidosPorDia.length) {
      alert("No hay productos vendidos por día para exportar.");
      return;
    }

    const datos = productosVendidosPorDia.map((producto) => ({
      "Producto": producto.producto || "",
      "Categoría": producto.categoria || "",
      "Domingo": Number(producto.domingo || 0),
      "Lunes": Number(producto.lunes || 0),
      "Martes": Number(producto.martes || 0),
      "Miércoles": Number(producto.miercoles || 0),
      "Jueves": Number(producto.jueves || 0),
      "Viernes": Number(producto.viernes || 0),
      "Sábado": Number(producto.sabado || 0),
    }));

    const worksheet = XLSX.utils.json_to_sheet(datos);

    worksheet["!cols"] = [
      { wch: 30 },
      { wch: 22 },
      { wch: 12 },
      { wch: 12 },
      { wch: 12 },
      { wch: 12 },
      { wch: 12 },
      { wch: 12 },
      { wch: 12 },
    ];

    const workbook = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(
      workbook,
      worksheet,
      "Productos por día"
    );

    XLSX.writeFile(
      workbook,
      `productos_vendidos_por_dia_${new Date()
        .toISOString()
        .slice(0, 10)}.xlsx`
    );
  };

  const exportarProductosVendidosPorDiaPdf = () => {
    if (!productosVendidosPorDia.length) {
      alert("No hay productos vendidos por día para exportar.");
      return;
    }

    const limpiarPdf = (valor) =>
      String(valor ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^\x20-\x7E]/g, "")
        .replace(/[()\\]/g, (m) => `\\${m}`);

    const cortar = (valor, maximo) =>
      String(valor ?? "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, maximo);

    const fechaReporte = new Date().toLocaleString("es-EC");

    const filtrosUsados = [
      productosPorDiaFiltros.fecha_inicio
        ? `Desde: ${productosPorDiaFiltros.fecha_inicio}`
        : "",
      productosPorDiaFiltros.fecha_fin
        ? `Hasta: ${productosPorDiaFiltros.fecha_fin}`
        : "",
      productosPorDiaFiltros.ubicacion
        ? `Ubicacion: ${productosPorDiaFiltros.ubicacion}`
        : "Ubicacion: Todas",
      productosPorDiaFiltros.comprado
        ? `Comprado: ${productosPorDiaFiltros.comprado}`
        : "Comprado: Todos",
    ]
      .filter(Boolean)
      .join(" | ");

    const lineas = [
      "POS NUBE - REPORTE DE PRODUCTOS VENDIDOS POR DIA",
      `Institucion: ${institucionActiva?.nombre || "POS NUBE"}`,
      `Generado: ${fechaReporte}`,
      filtrosUsados,
      `Total productos: ${productosVendidosPorDia.length}`,
      "--------------------------------------------------------------------------------------------------------------",
      "Producto              Categoria          Dom  Lun  Mar  Mie  Jue  Vie  Sab  Total",
      "--------------------------------------------------------------------------------------------------------------",
    ];

    let totalGeneral = 0;

    productosVendidosPorDia.forEach((producto) => {
      const dias = [
        Number(producto.domingo || 0),
        Number(producto.lunes || 0),
        Number(producto.martes || 0),
        Number(producto.miercoles || 0),
        Number(producto.jueves || 0),
        Number(producto.viernes || 0),
        Number(producto.sabado || 0),
      ];

      const totalProducto = dias.reduce(
        (acumulado, cantidad) => acumulado + cantidad,
        0
      );

      totalGeneral += totalProducto;

      lineas.push(
        [
          cortar(producto.producto || "-", 21).padEnd(21, " "),
          cortar(producto.categoria || "-", 18).padEnd(18, " "),
          ...dias.map((cantidad) =>
            String(cantidad).padStart(4, " ")
          ),
          String(totalProducto).padStart(6, " "),
        ].join(" ")
      );
    });

    lineas.push(
      "--------------------------------------------------------------------------------------------------------------"
    );

    lineas.push(
      `TOTAL UNIDADES VENDIDAS: ${totalGeneral}`
    );

    const pageWidth = 792;
    const pageHeight = 612;
    const marginLeft = 28;
    const startY = 578;
    const lineHeight = 11;
    const linesPerPage = 46;
    const paginas = [];

    for (let i = 0; i < lineas.length; i += linesPerPage) {
      paginas.push(lineas.slice(i, i + linesPerPage));
    }

    const objetos = [];

    const agregarObjeto = (contenido) => {
      objetos.push(contenido);
      return objetos.length;
    };

    const fontObj = agregarObjeto(
      "<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>"
    );

    const pageRefs = [];

    paginas.forEach((lineasPagina) => {
      let stream = "BT\n/F1 8 Tf\n";
      let y = startY;

      lineasPagina.forEach((linea) => {
        stream += `1 0 0 1 ${marginLeft} ${y} Tm (${limpiarPdf(
          linea
        )}) Tj\n`;

        y -= lineHeight;
      });

      stream += "ET";

      const streamObj = agregarObjeto(
        `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`
      );

      const pageObj = agregarObjeto(
        `<< /Type /Page /Parent 0 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] ` +
          `/Resources << /Font << /F1 ${fontObj} 0 R >> >> ` +
          `/Contents ${streamObj} 0 R >>`
      );

      pageRefs.push(pageObj);
    });

    const pagesObj = agregarObjeto(
      `<< /Type /Pages /Kids [${pageRefs
        .map((numero) => `${numero} 0 R`)
        .join(" ")}] /Count ${pageRefs.length} >>`
    );

    pageRefs.forEach((pageObj) => {
      objetos[pageObj - 1] = objetos[pageObj - 1].replace(
        "/Parent 0 0 R",
        `/Parent ${pagesObj} 0 R`
      );
    });

    const catalogObj = agregarObjeto(
      `<< /Type /Catalog /Pages ${pagesObj} 0 R >>`
    );

    let pdf = "%PDF-1.4\n";
    const offsets = [0];

    objetos.forEach((objeto, index) => {
      offsets.push(pdf.length);
      pdf += `${index + 1} 0 obj\n${objeto}\nendobj\n`;
    });

    const xrefOffset = pdf.length;

    pdf += `xref\n0 ${objetos.length + 1}\n`;
    pdf += "0000000000 65535 f \n";

    offsets.slice(1).forEach((offset) => {
      pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
    });

    pdf +=
      `trailer\n<< /Size ${objetos.length + 1} /Root ${catalogObj} 0 R >>\n` +
      `startxref\n${xrefOffset}\n%%EOF`;

    const blob = new Blob(
      [pdf],
      { type: "application/pdf" }
    );

    const url = window.URL.createObjectURL(blob);
    const enlace = document.createElement("a");

    enlace.href = url;
    enlace.download = `productos_vendidos_por_dia_${new Date()
      .toISOString()
      .slice(0, 10)}.pdf`;

    document.body.appendChild(enlace);
    enlace.click();
    document.body.removeChild(enlace);
    window.URL.revokeObjectURL(url);
  };

  const cargarGaleriaProductos = async () => {
    if (!["ADMIN","SUPER_ADMIN"].includes(rolActual)) return [];
    const token = localStorage.getItem("token");
    const institucionId = obtenerInstitucionActivaId();
    if (!token || !institucionId) return [];
    setCargandoGaleria(true);
    try {
      const res = await fetch(`${API_URL}/api/productos/galeria?institucion_id=${institucionId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => []);
      const propias = res.ok && Array.isArray(data) ? data : [];
      setGaleriaProductos(propias);
      return propias;
    } catch (error) {
      console.error("Error cargando galería:", error);
      return [];
    } finally {
      setCargandoGaleria(false);
    }
  };

  const subirFotoGaleria = async (archivo) => {
    if (!["ADMIN","SUPER_ADMIN"].includes(rolActual) || !archivo) return;
    const permitidos = ["image/jpeg","image/png","image/webp"];
    if (!permitidos.includes(String(archivo.type || "").toLowerCase())) {
      alert("Formato no permitido. Usa JPG, JPEG, PNG o WEBP."); return;
    }
    if (archivo.size > 2 * 1024 * 1024) {
      alert("La imagen supera 2 MB."); return;
    }
    const lector = new FileReader();
    lector.onload = async () => {
      const nombre = window.prompt("Nombre para esta foto en la galería:", archivo.name.replace(/\.[^.]+$/, ""));
      if (!nombre) return;
      try {
        const token = localStorage.getItem("token");
        const institucionId = obtenerInstitucionActivaId();
        const res = await fetch(`${API_URL}/api/productos/galeria`, {
          method:"POST",
          headers:{"Content-Type":"application/json",Authorization:`Bearer ${token}`},
          body:JSON.stringify({institucion_id:Number(institucionId),nombre:String(nombre).trim(),imagen:String(lector.result||"")}),
        });
        const data = await res.json().catch(()=>({}));
        if(!res.ok){alert(data.message||data.error||"No se pudo guardar la foto");return;}
        await cargarGaleriaProductos();
      } catch(error){console.error(error);alert("No se pudo guardar la foto");}
    };
    lector.readAsDataURL(archivo);
  };


  const asignarImagenGaleriaAProducto = async () => {
    if (!["ADMIN", "SUPER_ADMIN"].includes(rolActual)) return;

    const productoId = Number(productoGaleriaSeleccionadoId || 0);
    const foto = imagenGaleriaSeleccionada;

    if (!productoId) {
      alert("Primero selecciona el producto de la base.");
      return;
    }

    if (!foto?.imagen) {
      alert("Ahora selecciona una imagen de la galería.");
      return;
    }

    try {
      setAsignandoImagenGaleria(true);

      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();

      if (!token || !institucionId) {
        throw new Error("Sesión o institución no válida.");
      }

      const res = await fetch(
        `${API_URL}/api/productos/galeria/asignar/${productoId}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            institucion_id: Number(institucionId),
            imagen: foto.imagen,
          }),
        }
      );

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(
          data.message || data.error || "No se pudo asignar la imagen."
        );
      }

      setProductos((actuales) =>
        (Array.isArray(actuales) ? actuales : []).map((producto) =>
          Number(producto.id) === productoId
            ? {
                ...producto,
                imagen: data?.producto?.imagen || foto.imagen,
              }
            : producto
        )
      );

      // Confirmar contra la base real para que Nueva Orden reciba la imagen guardada.
      await cargarProductos();

      const nombreProducto =
        data?.producto?.nombre ||
        productos.find((producto) => Number(producto.id) === productoId)?.nombre ||
        "Producto";

      setImagenGaleriaSeleccionada(null);

      alert(`Imagen asignada a ${nombreProducto}.`);
    } catch (error) {
      console.error("Error asignando imagen al producto:", error);
      alert(error.message || "No se pudo asignar la imagen al producto.");
    } finally {
      setAsignandoImagenGaleria(false);
    }
  };

  const eliminarFotoGaleria = async (foto) => {
    if (!foto?.id || foto?.base || !window.confirm(`¿Eliminar de la galería ${foto.nombre || "esta foto"}?`)) return;
    try {
      const token=localStorage.getItem("token");
      const institucionId=obtenerInstitucionActivaId();
      const res=await fetch(`${API_URL}/api/productos/galeria/${foto.id}?institucion_id=${institucionId}`,{method:"DELETE",headers:{Authorization:`Bearer ${token}`}});
      const data=await res.json().catch(()=>({}));
      if(!res.ok){alert(data.message||data.error||"No se pudo eliminar");return;}
      await cargarGaleriaProductos();
    } catch(error){console.error(error);alert("No se pudo eliminar la foto");}
  };


  // Importación global de Menú Cafetería.
  // Respeta la institución activa y no altera existencias de productos existentes.
  const importarArchivoMenu = async (event) => {
    const archivo = event?.target?.files?.[0] || null;
    if (event?.target) event.target.value = "";
    if (!archivo) return;

    const institucionId = Number(obtenerInstitucionActivaId() || 0);
    const rol = normalizarRol(usuario?.rol || rolActual);
    if (!institucionId) return alert("No hay una institución activa para realizar la importación.");
    if (!["SUPER_ADMIN","ADMIN","ENCARGADO_LOCAL","CAJERO"].includes(rol)) {
      return alert("Tu usuario no tiene permisos para importar productos.");
    }

    const extension = String(archivo.name || "").split(".").pop()?.toLowerCase();
    if (!["xlsx","xls","xlsb","csv","txt"].includes(extension)) {
      return alert("Formato no soportado. Usa XLSX, XLS, XLSB, CSV o TXT.");
    }

    const normalizarEncabezado=(valor)=>String(valor??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase().replace(/[^a-z0-9]+/g,"_").replace(/^_+|_+$/g,"");
    const normalizarComparacion=(valor)=>String(valor??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toUpperCase().replace(/\s+/g," ");
    const numeroFlexibleMenu=(valor,fallback=0)=>{
      if(valor===null||valor===undefined||String(valor).trim()==="")return fallback;
      if(typeof valor==="number")return Number.isFinite(valor)?valor:fallback;
      let texto=String(valor).trim().replace(/\s/g,"").replace(/\$/g,"").replace(/%/g,"");
      const ultimaComa=texto.lastIndexOf(","),ultimoPunto=texto.lastIndexOf(".");
      if(ultimaComa>ultimoPunto)texto=texto.replace(/\./g,"").replace(",",".");
      else if(ultimoPunto>ultimaComa&&ultimaComa>=0)texto=texto.replace(/,/g,"");
      else texto=texto.replace(",",".");
      texto=texto.replace(/[^0-9.-]/g,"");
      const numero=Number(texto);return Number.isFinite(numero)?numero:fallback;
    };

    try {
      setImportandoMenu(true);
      const token=localStorage.getItem("token");
      if(!token)throw new Error("La sesión no es válida.");
      const buffer=await archivo.arrayBuffer();
      const workbook=XLSX.read(buffer,{type:"array"});
      const primeraHoja=workbook.SheetNames?.[0];
      if(!primeraHoja)throw new Error("El archivo no contiene hojas.");
      const filasCrudas=XLSX.utils.sheet_to_json(workbook.Sheets[primeraHoja],{defval:"",raw:false});
      if(!filasCrudas.length)throw new Error("El archivo no contiene productos.");

      const filas=filasCrudas.map((fila,indice)=>{
        const n={};Object.entries(fila||{}).forEach(([clave,valor])=>{n[normalizarEncabezado(clave)]=valor;});
        return {
          fila:indice+2,
          nombre:String(n.nombre??n.producto??n.alimento??n.articulo??"").trim(),
          codigo:String(n.codigo??n.codigo_producto??n.sku??n.referencia??"").trim(),
          categoria:String(n.categoria??n.familia??n.grupo??n.tipo??"").trim(),
          descripcion:String(n.descripcion??n.detalle??n.observacion??"").trim(),
          precio:numeroFlexibleMenu(n.precio??n.precio_venta??n.pvp??n.valor_venta??0,0),
          impuesto:numeroFlexibleMenu(n.iva??n.impuesto??n.porcentaje_iva??n.porcentaje_impuesto??0,0),
          costo:numeroFlexibleMenu(n.costo??n.costo_unitario??n.precio_costo??0,0),
        };
      }).filter((fila)=>fila.nombre);
      if(!filas.length)throw new Error('No se encontró una columna "Nombre" o "Producto" con datos.');

      const actuales=Array.isArray(productos)?[...productos]:[];
      const procesadosArchivo=new Set();let nuevos=0,actualizados=0,omitidos=0;const errores=[];
      for(const fila of filas){
        const claveArchivo=fila.codigo?`C:${normalizarComparacion(fila.codigo)}`:`N:${normalizarComparacion(fila.nombre)}`;
        if(procesadosArchivo.has(claveArchivo)){omitidos+=1;continue;}procesadosArchivo.add(claveArchivo);
        const existente=actuales.find((p)=>{
          const porCodigo=fila.codigo&&normalizarComparacion(p?.codigo)===normalizarComparacion(fila.codigo);
          const porNombre=normalizarComparacion(p?.nombre)===normalizarComparacion(fila.nombre);
          return porCodigo||porNombre;
        });
        const comun={institucion_id:institucionId,nombre:fila.nombre,codigo:fila.codigo||existente?.codigo||null,descripcion:fila.descripcion||existente?.descripcion||null,precio:Number(fila.precio||0),categoria:fila.categoria||existente?.categoria||null,impuesto:Number(fila.impuesto||0),costo:Number(fila.costo||0),activo:existente?existente.activo!==false:true};
        const payload=existente?comun:{...comun,stock:0,stock_minimo:0,concepto_inicial:"COMPRA",observacion_inicial:"Producto creado mediante importación de Menú Cafetería"};
        try{
          const res=await fetch(existente?`${API_URL}/api/productos/${existente.id}`:`${API_URL}/api/productos`,{method:existente?"PUT":"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${token}`},body:JSON.stringify(payload)});
          const data=await res.json().catch(()=>({}));if(!res.ok)throw new Error(data?.message||data?.error||"No se pudo guardar el producto");
          if(existente){const pos=actuales.findIndex((p)=>Number(p.id)===Number(existente.id));if(pos>=0)actuales[pos]={...actuales[pos],...data};actualizados+=1;}else{actuales.push(data);nuevos+=1;}
        }catch(errorFila){errores.push(`Fila ${fila.fila} - ${fila.nombre}: ${errorFila.message}`);}
      }
      await Promise.all([cargarProductos(),cargarExistenciasInventario()]);
      alert(`Importación finalizada para ${institucionActiva?.nombre||"la institución activa"}.\n\nNuevos: ${nuevos}\nActualizados: ${actualizados}\nDuplicados del archivo omitidos: ${omitidos}\nErrores: ${errores.length}`+(errores.length?`\n\nPrimeros errores:\n${errores.slice(0,8).join("\n")}`:""));
    } catch(error){console.error("Error importando Menú Cafetería:",error);alert(error?.message||"No se pudo importar el archivo.");}
    finally{setImportandoMenu(false);}
  };

    const crearProducto = async (e) => {
    e.preventDefault();

    try {
      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();

      if (!token || !institucionId) {
        alert("Sesión o institución no válida");
        return;
      }

      const res = await fetch(`${API_URL}/api/productos`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          institucion_id:Number(institucionId),
          jornada_id:null,
          nombre:productoForm.nombre,
          codigo:productoForm.codigo||null,
          descripcion:productoForm.descripcion,
          precio: Number(productoForm.precio || 0),
          stock: Number(productoForm.stock || 0),
          stock_minimo:Number(productoForm.stock_minimo||0),
          categoria:productoForm.categoria,
          imagen:productoForm.imagen||null,
          concepto_inicial:"COMPRA",
          observacion_inicial:"Producto creado desde Menú Cafetería",
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        alert(data.message || "Error creando producto");
        return;
      }

      limpiarFormularioProducto();
      await cargarProductos();
      alert("Producto creado correctamente");
    } catch (error) {
      console.error("Error creando producto:", error);
      alert("No se pudo crear el producto");
    }
  };

  const actualizarProducto = async (e) => {
    e.preventDefault();

    try {
      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();

      // La pantalla nueva de Menú Cafetería trabaja con productoEditando.
      // Se conserva editandoProductoId como respaldo para no romper flujos antiguos.
      const productoId = Number(
        productoEditando?.id || editandoProductoId || 0
      );

      if (!token || !institucionId || !productoId) {
        alert("No se puede actualizar el producto");
        return;
      }

      const productoActual =
        productos.find((p) => Number(p.id) === productoId) ||
        productoEditando ||
        null;

      const precioNuevo = Number(productoForm.precio);

      if (!String(productoForm.nombre || "").trim()) {
        alert("El nombre del producto es obligatorio");
        return;
      }

      if (!Number.isFinite(precioNuevo) || precioNuevo < 0) {
        alert("Ingresa un precio válido");
        return;
      }

      // IMPORTANTE:
      // Desde Menú Cafetería se actualizan únicamente los datos comerciales.
      // NO enviamos stock ni stock_minimo para no alterar las existencias
      // de BAR PRINCIPAL, KIOSKO u otros puntos.
      const payload = {
        institucion_id: Number(institucionId),
        nombre: String(productoForm.nombre || "").trim(),
        codigo: String(productoForm.codigo || "").trim() || null,
        precio: precioNuevo,
        categoria: String(productoForm.categoria || "").trim() || null,
        imagen: productoForm.imagen || null,
        activo: productoActual?.activo ?? true,
      };

      const res = await fetch(`${API_URL}/api/productos/${productoId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        alert(data.error || data.message || "Error actualizando producto");
        return;
      }

      setProductoEditando(null);
      setEditandoProductoId(null);
      setMostrarFormularioProducto(false);
      setProductoForm({
        nombre: "",
        codigo: "",
        precio: "",
        categoria: "",
        stock: "",
        imagen: "",
        activo: true,
      });

      await Promise.all([
        cargarProductos(),
        cargarExistenciasInventario(),
      ]);

      alert("Producto actualizado correctamente");
    } catch (error) {
      console.error("Error actualizando producto:", error);
      alert(error?.message || "No se pudo actualizar el producto");
    }
  };


  const eliminarProducto = async (producto) => {
    const confirmado = window.confirm(
      `¿Deseas eliminar el producto ${producto.nombre || ""}?`
    );

    if (!confirmado) return;

    try {
      const token = localStorage.getItem("token");

      if (!token) {
        alert("Sesión no válida");
        return;
      }

      const res = await fetch(`${API_URL}/api/productos/${producto.id}/desactivar`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await res.json();

      if (!res.ok) {
        alert(data.message || "Error eliminando producto");
        return;
      }

      if (editandoProductoId === producto.id) {
        limpiarFormularioProducto();
      }

      await cargarProductos();
      alert("Producto eliminado correctamente");
    } catch (error) {
      console.error("Error eliminando producto:", error);
      alert("No se pudo eliminar el producto");
    }
  };

  const restaurarProducto = async (producto) => {
    const confirmado = window.confirm(
      `¿Deseas restaurar el producto ${producto.nombre || ""}?`
    );

    if (!confirmado) return;

    try {
      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();

      if (!token || !institucionId) {
        alert("Sesión no válida");
        return;
      }

      const payload = {
        institucion_id: Number(institucionId),
        nombre: producto.nombre,
        descripcion: producto.descripcion,
        precio: Number(producto.precio || 0),
        stock: Number(producto.stock || 0),
        stock_minimo: Number(producto.stock_minimo || 0),
        categoria: producto.categoria || "",
        activo: true,
      };

      const res = await fetch(`${API_URL}/api/productos/${producto.id}/reactivar`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        alert(data.message || "Error restaurando producto");
        return;
      }

      await cargarProductos();
      alert("Producto restaurado correctamente");
    } catch (error) {
      console.error("Error restaurando producto:", error);
      alert("No se pudo restaurar el producto");
    }
  };

  const aplicarMovimientoInventario = async (e) => {
    e.preventDefault();

    try {
      const token = localStorage.getItem("token");

      if (!token) {
        alert("Sesión no válida");
        return;
      }

      if (!inventarioForm.producto_id || inventarioForm.cantidad === "") {
        alert("Debes seleccionar un producto y una cantidad");
        return;
      }

      const producto = productos.find(
        (p) => String(p.id) === String(inventarioForm.producto_id)
      );

      if (!producto) {
        alert("Producto no encontrado");
        return;
      }

      const cantidad = Number(inventarioForm.cantidad || 0);
      const stockActual = Number(producto.stock || 0);
      const institucionId = obtenerInstitucionActivaId();

      if (!institucionId) {
        alert("Institución no válida");
        return;
      }

      if (Number.isNaN(cantidad) || cantidad < 0) {
        alert("La cantidad no es válida");
        return;
      }

      let nuevoStock = stockActual;

      if (inventarioForm.tipo === "ENTRADA") {
        if (cantidad <= 0) {
          alert("La cantidad debe ser mayor a 0");
          return;
        }
        nuevoStock = stockActual + cantidad;
      }

      if (inventarioForm.tipo === "SALIDA") {
        if (cantidad <= 0) {
          alert("La cantidad debe ser mayor a 0");
          return;
        }
        nuevoStock = stockActual - cantidad;

        if (nuevoStock < 0) {
          alert("No puedes dejar el stock en negativo");
          return;
        }
      }

      if (inventarioForm.tipo === "AJUSTE") {
        nuevoStock = cantidad;
      }

      const payload = {
        institucion_id: Number(institucionId),
        nombre: producto.nombre,
        descripcion: producto.descripcion,
        precio: Number(producto.precio || 0),
        stock: nuevoStock,
        stock_base: stockActual,
        stock_minimo: Number(producto.stock_minimo || 0),
        categoria: producto.categoria || "",
        activo: producto.activo,
      };

      const res = await fetch(`${API_URL}/api/productos/${producto.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        alert(data.message || "Error actualizando inventario");
        return;
      }

      const nombreMovimiento = producto.nombre || "Producto";

      // El backend registra el movimiento de stock en su transacción;
      // no duplicar la escritura del Kardex desde este formulario.

      setInventarioForm({
        producto_id: "",
        tipo: "ENTRADA",
        cantidad: "",
        motivo: "",
      });

      await cargarProductos();
      alert(
        `${nombreMovimiento}: stock anterior ${stockActual}, movimiento ${inventarioForm.tipo} ${cantidad}, stock nuevo ${nuevoStock}`
      );
    } catch (error) {
      console.error("Error actualizando inventario:", error);
      alert("No se pudo actualizar el inventario");
    }
  };

  const crearAlumno = async (e) => {
    e.preventDefault();

    try {
      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();

      if (!token || !institucionId) {
        alert("Sesión o institución no válida");
        return;
      }

      const payload = {
        institucion_id: Number(institucionId),
        cedula: alumnoForm.cedula,
        nombres: alumnoForm.nombres,
        apellidos: alumnoForm.apellidos,
        curso: alumnoForm.curso,
        paralelo: alumnoForm.paralelo,
        // saldo no se envía: todo alumno nuevo inicia en $0.00,
      };

      const res = await fetch(`${API_URL}/api/alumnos`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        alert(data.message || "Error creando alumno");
        return;
      }

      limpiarFormularioAlumno();
      await cargarAlumnos();
      setFiltroAlumnos("todos");
      alert("Alumno creado correctamente");
    } catch (error) {
      console.error("Error creando alumno:", error);
      alert("No se pudo crear el alumno");
    }
  };

  const actualizarAlumno = async (e) => {
    e.preventDefault();

    try {
      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();

      if (!token || !institucionId || !editandoAlumnoId) {
        alert("No se puede actualizar el alumno");
        return;
      }

      const payload = {
        institucion_id: Number(institucionId),
        cedula: alumnoForm.cedula,
        nombres: alumnoForm.nombres,
        apellidos: alumnoForm.apellidos,
        curso: alumnoForm.curso,
        paralelo: alumnoForm.paralelo,
        // saldo no se envía: el saldo solo cambia mediante recargas/consumos,
      };

      const res = await fetch(`${API_URL}/api/alumnos/${editandoAlumnoId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        alert(data.message || "Error actualizando alumno");
        return;
      }

      limpiarFormularioAlumno();
      await cargarAlumnos();
      alert("Alumno actualizado correctamente");
    } catch (error) {
      console.error("Error actualizando alumno:", error);
      alert("No se pudo actualizar el alumno");
    }
  };

  const iniciarEdicionAlumno = (alumno) => {
    setEditandoAlumnoId(alumno.id);
    setAlumnoForm({
      cedula: obtenerCedulaAlumno(alumno),
      nombres: alumno.nombres || "",
      apellidos: alumno.apellidos || "",
      curso: alumno.curso || "",
      paralelo: alumno.paralelo || "",
      saldo: "",
    });
    setVista("alumnos");
  };

  const eliminarAlumno = async (alumno) => {
    const confirmado = window.confirm(
      `¿Deseas eliminar al alumno ${alumno.nombres || ""} ${alumno.apellidos || ""}?`
    );

    if (!confirmado) return;

    try {
      const token = localStorage.getItem("token");

      if (!token) {
        alert("Sesión no válida");
        return;
      }

      const res = await fetch(`${API_URL}/api/alumnos/${alumno.id}/desactivar`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await res.json();

      if (!res.ok) {
        alert(data.message || "Error eliminando alumno");
        return;
      }

      if (editandoAlumnoId === alumno.id) {
        limpiarFormularioAlumno();
      }

      await cargarAlumnos();
      alert("Alumno eliminado correctamente");
    } catch (error) {
      console.error("Error eliminando alumno:", error);
      alert("No se pudo eliminar el alumno");
    }
  };

  const restaurarAlumno = async (alumno) => {
    const confirmado = window.confirm(
      `¿Deseas restaurar al alumno ${alumno.nombres || ""} ${alumno.apellidos || ""}?`
    );

    if (!confirmado) return;

    try {
      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();

      if (!token || !institucionId) {
        alert("Sesión no válida");
        return;
      }

      const payload = {
        institucion_id: Number(institucionId),
        cedula: obtenerCedulaAlumno(alumno),
        nombres: alumno.nombres,
        apellidos: alumno.apellidos,
        curso: alumno.curso,
        paralelo: alumno.paralelo,
        correo: alumno.correo,
        saldo: Number(alumno.saldo || 0),
        activo: true,
      };

      const res = await fetch(`${API_URL}/api/alumnos/${alumno.id}/reactivar`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        alert(data.message || "Error restaurando alumno");
        return;
      }

      await cargarAlumnos();
      alert("Alumno restaurado correctamente");
    } catch (error) {
      console.error("Error restaurando alumno:", error);
      alert("No se pudo restaurar el alumno");
    }
  };

  const crearRecarga = async (e) => {
    e.preventDefault();

    try {
      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();

      if (!token || !institucionId) {
        alert("Sesión o institución no válida");
        return;
      }

      if (!recargaForm.alumno_id || Number(recargaForm.monto || 0) <= 0) {
        alert("Debes seleccionar un alumno y registrar un monto válido.");
        return;
      }

      if (recargaForm.metodo_pago === "TRANSFERENCIA") {
        if (!String(recargaForm.fecha_transferencia || "").trim()) {
          alert("Debes ingresar la fecha en que se realizó la transferencia.");
          return;
        }

        if (!String(recargaForm.numero_comprobante || "").trim()) {
          alert("Debes ingresar el No. de comprobante de la transferencia.");
          return;
        }
      }

      const payload = {
        institucion_id: Number(institucionId),
        alumno_id: Number(recargaForm.alumno_id),
        monto: Number(recargaForm.monto || 0),
        metodo_pago: recargaForm.metodo_pago,
        numero_comprobante:
          recargaForm.metodo_pago === "TRANSFERENCIA"
            ? String(recargaForm.numero_comprobante || "").trim()
            : null,
        fecha_transferencia:
          recargaForm.metodo_pago === "TRANSFERENCIA"
            ? String(recargaForm.fecha_transferencia || "").trim()
            : null,
        observacion: recargaForm.observacion,
      };

      const res = await fetch(`${API_URL}/api/recargas`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        alert(data.message || "Error creando recarga");
        return;
      }

      limpiarFormularioRecarga();
      await cargarRecargas();
      await cargarAlumnos();
      await cargarResumen();
      alert("Recarga registrada correctamente");
    } catch (error) {
      console.error("Error creando recarga:", error);
      alert("No se pudo registrar la recarga");
    }
  };

  const escaparHtmlTicket = (valor) =>
    String(valor ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");

  const imprimirCierreCaja = async (cierre) => {
    if (!cierre) {
      alert("No existen datos del cierre para imprimir.");
      return;
    }

    const montoTicket = (valor) => Number(valor || 0);
    const monedaTicket = (valor) => {
      const numero = Number(valor || 0);
      return numero < 0
        ? `-$${Math.abs(numero).toFixed(2)}`
        : `$${numero.toFixed(2)}`;
    };
    const recargaEfectivoTicket = montoTicket(cierre.recargas_efectivo);
    const recargaTransferenciaTicket = montoTicket(cierre.recargas_transferencia);
    const ventasEfectivoTicket = montoTicket(cierre.ventas_efectivo);
    const ventasTransferenciaTicket = montoTicket(cierre.ventas_transferencia);
    const ventasSaldoTicket = montoTicket(cierre.ventas_saldo);
    const ventasCreditoTicket = montoTicket(cierre.ventas_credito);
    const ventasTarjetaHistoricaTicket = montoTicket(cierre.ventas_tarjeta);
    const egresosTicket = montoTicket(cierre.egresos_total);
    const contadoTicket = montoTicket(cierre.efectivo_contado);
    const subtotalRecargasTicket = recargaEfectivoTicket + recargaTransferenciaTicket;
    const subtotalVentasTicket =
      ventasEfectivoTicket +
      ventasTransferenciaTicket +
      ventasSaldoTicket +
      ventasCreditoTicket +
      ventasTarjetaHistoricaTicket;
    const efectivoEsperadoTicket =
      ventasEfectivoTicket + recargaEfectivoTicket - egresosTicket;
    const diferenciaEfectivoTicket = contadoTicket - efectivoEsperadoTicket;
    const granTotalTicket = subtotalRecargasTicket + subtotalVentasTicket;
    const estadoTicket = String(cierre.estado_cierre || "CERRADA").toUpperCase();
    const fechaOperativaTicket = formatearSoloFecha(cierre.fecha);

    // IMPORTANTE Q2 / iMin:
    // periodo_hasta_ecuador ya viene convertido por backend a hora Ecuador.
    // Antes se ignoraba ese valor al imprimir un cierre recién creado y el
    // dispositivo volvía a interpretar el timestamp crudo, provocando una hora
    // distinta a la mostrada en pantalla.
    const periodoHastaEcuadorTexto = String(
      cierre.periodo_hasta_ecuador || ""
    ).trim();

    const partesPeriodoHastaEcuador =
      periodoHastaEcuadorTexto.match(
        /^(\d{2}\/\d{2}\/\d{4})\s+(\d{2}:\d{2}:\d{2})$/
      );

    const fechaCierreTicket =
      cierre.fecha_cierre_ecuador ||
      partesPeriodoHastaEcuador?.[1] ||
      formatearSoloFecha(
        cierre.periodo_hasta || cierre.created_at || cierre.fecha
      );

    const horaCierreTicket =
      cierre.hora_cierre_ecuador ||
      partesPeriodoHastaEcuador?.[2] ||
      formatearSoloHora(cierre.periodo_hasta || cierre.created_at);
    const signoDiferenciaTicket =
      Math.abs(diferenciaEfectivoTicket) < 0.005
        ? "CUADRADO"
        : diferenciaEfectivoTicket > 0
        ? "SOBRA"
        : "FALTA";
    const textoCompactoCierre = [
      "CIERRE DE CAJA",
      institucionActiva?.nombre || cierre.institucion_nombre || "POS NUBE",
      `Codigo: ${obtenerCodigoCierre(cierre)}`,
      `Ubicacion: ${cierre.punto_nombre || "PRINCIPAL"}`,
      `Jornada: #${cierre.jornada_id || "-"}`,
      `Fecha operativa: ${fechaOperativaTicket}`,
      `Cierre: ${fechaCierreTicket} ${horaCierreTicket}`,
      `Estado: ${estadoTicket}`,
      `Usuario: ${cierre.usuario_nombre || cierre.usuario_correo || "Operador no registrado"}`,
      "------------------------------",
      "RECARGAS",
      `Efectivo: ${monedaTicket(recargaEfectivoTicket)}`,
      `Transferencia: ${monedaTicket(recargaTransferenciaTicket)}`,
      `SUBTOTAL RECARGAS: ${monedaTicket(subtotalRecargasTicket)}`,
      "------------------------------",
      "VENTAS",
      `Efectivo: ${monedaTicket(ventasEfectivoTicket)}`,
      `Transferencia: ${monedaTicket(ventasTransferenciaTicket)}`,
      `Saldo: ${monedaTicket(ventasSaldoTicket)}`,
      `Credito: ${monedaTicket(ventasCreditoTicket)}`,
      `SUBTOTAL VENTAS: ${monedaTicket(subtotalVentasTicket)}`,
      "------------------------------",
      `Egresos: ${monedaTicket(egresosTicket)}`,
      `EFECTIVO ESPERADO: ${monedaTicket(efectivoEsperadoTicket)}`,
      `EFECTIVO CONTADO: ${monedaTicket(contadoTicket)}`,
      `DIFERENCIA EFECTIVO: ${monedaTicket(diferenciaEfectivoTicket)}`,
      `RESULTADO: ${signoDiferenciaTicket}`,
      "------------------------------",
      `GRAN TOTAL MOV.: ${monedaTicket(granTotalTicket)}`,
      `Obs: ${cierre.observacion_automatica || cierre.observacion || "-"}`,
      "FIN DE CIERRE",
    ].join("\n");

    try {
      const cierreNativo = {
        tipo_documento: "CIERRE_CAJA",
        codigo_cierre: obtenerCodigoCierre(cierre),
        institucion:
          institucionActiva?.nombre ||
          cierre.institucion_nombre ||
          "POS NUBE",
        negocio: cierre.negocio || "POS NUBE",
        // La APK puede interpretar las fechas DATE del backend como medianoche UTC
        // y retroceder un día al mostrarlas en Ecuador. Enviamos el mismo día
        // operativo a mediodía UTC, que sigue siendo el mismo día en Ecuador.
        // Solo afecta el payload nativo de impresión; no modifica el cierre.
        fecha: `${normalizarFechaISO(cierre.fecha || obtenerFechaEcuadorISO())}T12:00:00.000Z`,
        fecha_operativa: fechaOperativaTicket,
        fecha_cierre: fechaCierreTicket,
        hora_cierre: horaCierreTicket,
        estado_cierre: estadoTicket,
        ubicacion: cierre.punto_nombre || "PRINCIPAL",
        punto_nombre: cierre.punto_nombre || "PRINCIPAL",
        jornada_id: cierre.jornada_id || null,
        periodo_desde: cierre.periodo_desde_ecuador || cierre.periodo_desde || null,
        periodo_hasta: cierre.periodo_hasta_ecuador || cierre.periodo_hasta || null,
        formato_compacto: true,
        texto_compacto: textoCompactoCierre,
        usuario:
          cierre.usuario_nombre ||
          cierre.usuario_correo ||
          "Operador no registrado",
          // conservar operador del cierre

        recargas_efectivo: Number(cierre.recargas_efectivo || 0),
        recargas_transferencia: Number(
          cierre.recargas_transferencia || 0
        ),
        ventas_efectivo: Number(cierre.ventas_efectivo || 0),
        ventas_transferencia: Number(
          cierre.ventas_transferencia || 0
        ),
        ventas_tarjeta: Number(cierre.ventas_tarjeta || 0),
        ventas_saldo: Number(cierre.ventas_saldo || 0),
        ventas_credito: Number(cierre.ventas_credito || 0),
        egresos_total: Number(cierre.egresos_total || 0),

        efectivo_contado: Number(cierre.efectivo_contado || 0),
        tarjeta_manual: Number(cierre.tarjeta_manual || 0),
        transferencia_manual: Number(
          cierre.transferencia_manual || 0
        ),

        diferencia_efectivo: Number(
          cierre.diferencia_efectivo || 0
        ),
        diferencia_tarjeta: Number(
          cierre.diferencia_tarjeta || 0
        ),
        diferencia_transferencia: Number(
          cierre.diferencia_transferencia || 0
        ),
        diferencia_general: Number(
          cierre.diferencia_general || 0
        ),
        subtotal_recargas: subtotalRecargasTicket,
        subtotal_ventas: subtotalVentasTicket,
        efectivo_esperado: efectivoEsperadoTicket,
        diferencia_efectivo_calculada: diferenciaEfectivoTicket,
        resultado_efectivo: signoDiferenciaTicket,
        gran_total_movimientos: granTotalTicket,

        observacion:
          cierre.observacion_automatica ||
          cierre.observacion ||
          "",

        denominaciones: Array.isArray(cierre.denominaciones)
          ? cierre.denominaciones.map((d) => ({
              tipo: d.tipo || "",
              denominacion: Number(d.denominacion || 0),
              cantidad: Number(d.cantidad || 0),
              total: Number(d.total || 0),
            }))
          : [],

        egresos: Array.isArray(cierre.egresos)
          ? cierre.egresos.map((e) => ({
              fecha: normalizarFechaISO(e.fecha),
              nombre:
                e.nombre_egreso ||
                e.nombre ||
                "Egreso",
              tipo: e.tipo_egreso || "",
              factura: e.numero_factura || "",
              total: Number(e.total || 0),
            }))
          : [],
      };

      if (
        window.POSNUBEPrinter &&
        typeof window.POSNUBEPrinter.imprimirTicket === "function"
      ) {
        window.POSNUBEPrinter.imprimirTicket(
          JSON.stringify(cierreNativo)
        );

        console.log(
          "Cierre enviado a impresora nativa iMin:",
          cierreNativo
        );
        return;
      }

      if (
        window.AndroidPrinter &&
        typeof window.AndroidPrinter.printTicket === "function"
      ) {
        window.AndroidPrinter.printTicket(
          JSON.stringify(cierreNativo)
        );
        return;
      }

      // ============================================================
      // IMPRESIÓN DIRECTA PC - PUENTE LOCAL
      // ============================================================
      // Para el cierre NO usamos páginas de 58x100 del driver.
      // El puente RAW imprime un rollo continuo, por lo que no se parte
      // antes de "Conteo de billetes y monedas" ni al final.
      try {
        const controladorCierre = new AbortController();
        const timeoutCierre = window.setTimeout(
          () => controladorCierre.abort(),
          2200
        );

        try {
          const respuestaPuenteCierre = await fetch(
            "http://127.0.0.1:17321/print-close",
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
              },
              body: JSON.stringify(cierreNativo),
              signal: controladorCierre.signal,
              cache: "no-store",
            }
          );

          if (respuestaPuenteCierre.ok) {
            console.log(
              "Cierre impreso completo mediante puente RAW local:",
              cierreNativo
            );
            return;
          }
        } finally {
          window.clearTimeout(timeoutCierre);
        }
      } catch (errorPuenteCierre) {
        console.warn(
          "Puente RAW de cierre no disponible; se usará impresión web:",
          errorPuenteCierre
        );
      }
    } catch (error) {
      console.error(
        "Error enviando cierre a impresora iMin/puente PC:",
        error
      );
    }

    // ============================================================
    // IMPRESIÓN PC / NAVEGADOR - RESPALDO
    // ============================================================
    // No usamos window.print() directamente sobre el modal porque el
    // detalle del cierre vive dentro de un contenedor fixed con scroll.
    // Chrome puede repetir la primera página en impresión dúplex.
    // En PC se crea un documento limpio y paginable exclusivamente
    // para impresión.
    try {
      const moneda = (valor) => {
        const numero = Number(valor || 0);
        return numero < 0
          ? `-$${Math.abs(numero).toFixed(2)}`
          : `$${numero.toFixed(2)}`;
      };

      const filasResumen = [
        ["Código cierre", obtenerCodigoCierre(cierre)],
        ["Ubicación", cierre.punto_nombre || "PRINCIPAL"],
        ["Jornada", `#${cierre.jornada_id || "-"}`],
        ["Fecha operativa", fechaOperativaTicket],
        ["Fecha de cierre", fechaCierreTicket],
        ["Hora de cierre", horaCierreTicket],
        ["Estado", estadoTicket],
        ["Usuario", cierre.usuario_nombre || cierre.usuario_correo || "Operador no registrado"],
        ["Recargas efectivo", moneda(recargaEfectivoTicket)],
        ["Recargas transferencia", moneda(recargaTransferenciaTicket)],
        ["Subtotal recargas", moneda(subtotalRecargasTicket)],
        ["Ventas efectivo", moneda(ventasEfectivoTicket)],
        ["Ventas transferencia", moneda(ventasTransferenciaTicket)],
        ["Ventas con saldo", moneda(ventasSaldoTicket)],
        ["Ventas con crédito", moneda(ventasCreditoTicket)],
        ["Subtotal ventas", moneda(subtotalVentasTicket)],
        ["Egresos", moneda(egresosTicket)],
        ["Efectivo esperado", moneda(efectivoEsperadoTicket)],
        ["Efectivo contado", moneda(contadoTicket)],
        ["Diferencia efectivo", moneda(diferenciaEfectivoTicket)],
        ["Resultado", signoDiferenciaTicket],
        ["Gran total movimientos", moneda(granTotalTicket)],
        ["Observación", cierre.observacion_automatica || cierre.observacion || "-"],
      ];

      const resumenHtml = filasResumen
        .map(
          ([etiqueta, valor]) => `
            <div class="dato">
              <div class="etiqueta">${escaparHtmlTicket(etiqueta)}</div>
              <div class="valor">${escaparHtmlTicket(valor)}</div>
            </div>
          `
        )
        .join("");

      const denominacionesHtml = (
        Array.isArray(cierre.denominaciones)
          ? cierre.denominaciones
          : []
      )
        .map(
          (d) => `
            <tr>
              <td>${Number(d.denominacion || 0).toFixed(2)}</td>
              <td>${escaparHtmlTicket(d.tipo || "")}</td>
              <td>${Number(d.cantidad || 0)}</td>
              <td>${moneda(d.total)}</td>
            </tr>
          `
        )
        .join("");

      const egresosHtml = (
        Array.isArray(cierre.egresos)
          ? cierre.egresos
          : []
      )
        .map(
          (e) => `
            <tr>
              <td>${escaparHtmlTicket(formatearSoloFecha(e.fecha))}</td>
              <td>${escaparHtmlTicket(
                e.nombre_egreso || e.nombre || "Egreso"
              )}</td>
              <td>${escaparHtmlTicket(e.tipo_egreso || "")}</td>
              <td>${escaparHtmlTicket(e.numero_factura || "-")}</td>
              <td>${moneda(e.total)}</td>
              <td>${escaparHtmlTicket(
                e.usuario || e.usuario_nombre || "-"
              )}</td>
            </tr>
          `
        )
        .join("");

      const ventanaImpresion = window.open(
        "",
        "_blank",
        "width=1000,height=800"
      );

      if (!ventanaImpresion) {
        alert(
          "El navegador bloqueó la ventana de impresión. Permite ventanas emergentes para POS NUBE e intenta nuevamente."
        );
        return;
      }

      ventanaImpresion.document.open();
      ventanaImpresion.document.write(`
        <!doctype html>
        <html lang="es">
          <head>
            <meta charset="utf-8" />
            <title>Cierre de caja - ${escaparHtmlTicket(
              formatearSoloFecha(cierre.fecha)
            )}</title>
            <style>
              * {
                box-sizing: border-box;
              }

              html,
              body {
                margin: 0;
                padding: 0;
                background: #fff;
                color: #111827;
                font-family: Arial, Helvetica, sans-serif;
                font-size: 9pt;
              }

              body {
                padding: 7mm 8mm;
              }

              h1 {
                margin: 0 0 8px;
                font-size: 16pt;
              }

              h2 {
                margin: 12px 0 6px;
                font-size: 11pt;
                page-break-after: avoid;
                break-after: avoid-page;
              }

              .resumen {
                display: grid;
                grid-template-columns: repeat(3, minmax(0, 1fr));
                gap: 4px;
              }

              .dato {
                border: 1px solid #d7dde5;
                border-radius: 6px;
                padding: 4px 5px;
                break-inside: avoid;
                page-break-inside: avoid;
              }

              .etiqueta {
                color: #64748b;
                font-size: 7.5pt;
                margin-bottom: 1px;
              }

              .valor {
                font-weight: 700;
                overflow-wrap: anywhere;
              }

              table {
                width: 100%;
                border-collapse: collapse;
                table-layout: auto;
              }

              thead {
                display: table-header-group;
              }

              tfoot {
                display: table-footer-group;
              }

              tr {
                break-inside: avoid;
                page-break-inside: avoid;
              }

              th,
              td {
                border-bottom: 1px solid #e5e7eb;
                padding: 4px 4px;
                text-align: left;
                vertical-align: top;
                font-size: 8pt;
              }

              th {
                background: #f5f7fa;
                font-weight: 700;
              }

              .sin-registros {
                padding: 12px 6px;
              }

              @page {
                size: auto;
                margin: 12mm;
              }

              @media print {
                html,
                body {
                  width: auto !important;
                  height: auto !important;
                  overflow: visible !important;
                }

                body {
                  padding: 0;
                }

                .resumen,
                table,
                tbody {
                  overflow: visible !important;
                }
              }
            </style>
          </head>

          <body>
            <h1>Detalle de cierre de caja</h1>

            <section class="resumen">
              ${resumenHtml}
            </section>

            <h2>Conteo de billetes y monedas</h2>
            <table>
              <thead>
                <tr>
                  <th>Denominación</th>
                  <th>Tipo</th>
                  <th>Cantidad</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                ${
                  denominacionesHtml ||
                  `
                    <tr>
                      <td colspan="4" class="sin-registros">
                        No se registraron denominaciones.
                      </td>
                    </tr>
                  `
                }
              </tbody>
            </table>

            <h2>Egresos incluidos en este cierre</h2>
            <table>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Nombre</th>
                  <th>Tipo</th>
                  <th>Factura</th>
                  <th>Valor</th>
                  <th>Usuario</th>
                </tr>
              </thead>
              <tbody>
                ${
                  egresosHtml ||
                  `
                    <tr>
                      <td colspan="6" class="sin-registros">
                        No hubo egresos activos en este cierre.
                      </td>
                    </tr>
                  `
                }
              </tbody>
            </table>
          </body>
        </html>
      `);
      ventanaImpresion.document.close();

      const ejecutarImpresion = () => {
        ventanaImpresion.focus();
        ventanaImpresion.print();

        ventanaImpresion.onafterprint = () => {
          ventanaImpresion.close();
        };
      };

      if (ventanaImpresion.document.readyState === "complete") {
        setTimeout(ejecutarImpresion, 250);
      } else {
        ventanaImpresion.onload = () => {
          setTimeout(ejecutarImpresion, 250);
        };
      }
    } catch (error) {
      console.error(
        "Error preparando impresión de cierre en PC:",
        error
      );
      alert(
        "No se pudo preparar la impresión del cierre. Intenta nuevamente."
      );
    }
  };

  const imprimirTicketVenta = async (ticket) => {
    if (!ticket) {
      alert("No existen datos para imprimir el ticket.");
      return;
    }

    // ============================================================
    // IMPRESIÓN NATIVA iMIN
    // ============================================================
    // La APK POSNUBEPrinter expone el puente JavaScript:
    // window.POSNUBEPrinter.imprimirTicket(json)
    //
    // Si POS NUBE está abierto dentro del iMin, se imprime directamente
    // en la impresora térmica integrada. En PC/navegador normal se conserva
    // la impresión web que ya existía.
    try {
      const detalleNativo = Array.isArray(ticket.detalle)
        ? ticket.detalle
        : Array.isArray(ticket.productos)
        ? ticket.productos
        : Array.isArray(ticket.items)
        ? ticket.items
        : [];

      const ticketNativo = {
        institucion:
          ticket.institucion_nombre ||
          ticket.institucion ||
          institucionActiva?.nombre ||
          "POS NUBE",
        orden:
          ticket.id ||
          ticket.venta_id ||
          ticket.orden ||
          "",
        fecha:
          ticket.created_at ||
          ticket.fecha ||
          new Date().toISOString(),
        cliente:
          ticket.alumno_nombre ||
          ticket.profesor_nombre ||
          ticket.cliente ||
          "Consumidor final",
        cajero:
          ticket.operador_nombre ||
          ticket.operador_correo ||
          ticket.cajero ||
          "Operador no registrado",
          // operador real guardado en la venta
        metodo_pago:
          ticket.metodo_pago ||
          ticket.forma_pago ||
          "EFECTIVO",
        total: Number(ticket.total || 0),
        subtotal: Number(
          ticket.subtotal !== undefined && ticket.subtotal !== null
            ? ticket.subtotal
            : ticket.total || 0
        ),
        observacion: ticket.observacion || "",
        saldo_anterior:
          ticket.saldo_anterior !== undefined
            ? ticket.saldo_anterior
            : null,
        saldo_restante:
          ticket.saldo_restante !== undefined
            ? ticket.saldo_restante
            : null,
        productos: detalleNativo.map((item) => {
          const cantidad = Number(item.cantidad || 0);
          const precio = Number(
            item.precio_unitario !== undefined
              ? item.precio_unitario
              : item.precio || 0
          );

          return {
            nombre:
              item.nombre ||
              item.producto_nombre ||
              item.descripcion ||
              "Producto",
            cantidad,
            precio,
            precio_unitario: precio,
            subtotal: Number(
              item.total !== undefined
                ? item.total
                : item.subtotal !== undefined
                ? item.subtotal
                : cantidad * precio
            ),
          };
        }),
      };

      if (
        window.POSNUBEPrinter &&
        typeof window.POSNUBEPrinter.imprimirTicket === "function"
      ) {
        window.POSNUBEPrinter.imprimirTicket(
          JSON.stringify(ticketNativo)
        );

        console.log(
          "Ticket enviado automáticamente a POSNUBEPrinter:",
          ticketNativo
        );

        return;
      }

      // Compatibilidad con una versión anterior del puente Android,
      // por si algún equipo todavía la tuviera instalada.
      if (
        window.AndroidPrinter &&
        typeof window.AndroidPrinter.printTicket === "function"
      ) {
        window.AndroidPrinter.printTicket(
          JSON.stringify(ticketNativo)
        );

        console.log(
          "Ticket enviado mediante puente Android anterior:",
          ticketNativo
        );

        return;
      }
    } catch (error) {
      console.error(
        "Error enviando ticket a la impresora iMin. Se usará impresión web:",
        error
      );
    }

    // ============================================================
    // IMPRESIÓN DIRECTA PC - PUENTE LOCAL ESC/POS
    // ============================================================
    // En PC intentamos imprimir directamente en Windows.
    // Esto evita completamente la página de Chrome y su largo fijo.
    // Si el puente no está disponible, se conserva la impresión web
    // existente como respaldo.
    // ============================================================
    try {
      const detallePC = Array.isArray(ticket.detalle)
        ? ticket.detalle
        : Array.isArray(ticket.productos)
        ? ticket.productos
        : Array.isArray(ticket.items)
        ? ticket.items
        : [];

      const ticketPC = {
        institucion:
          ticket.institucion_nombre ||
          ticket.institucion ||
          institucionActiva?.nombre ||
          "POS NUBE",
        orden:
          ticket.id ||
          ticket.venta_id ||
          ticket.orden ||
          "",
        fecha:
          ticket.created_at ||
          ticket.fecha ||
          new Date().toISOString(),
        cliente:
          ticket.alumno_nombre ||
          ticket.profesor_nombre ||
          ticket.cliente ||
          "Consumidor final",
        cajero:
          ticket.operador_nombre ||
          ticket.operador_correo ||
          ticket.cajero ||
          "Operador no registrado",
          // operador real guardado en la venta
        metodo_pago:
          ticket.metodo_pago ||
          ticket.forma_pago ||
          "EFECTIVO",
        subtotal: Number(
          ticket.subtotal !== undefined && ticket.subtotal !== null
            ? ticket.subtotal
            : ticket.total || 0
        ),
        total: Number(ticket.total || 0),
        observacion: ticket.observacion || "",
        saldo_anterior:
          ticket.saldo_anterior !== undefined
            ? ticket.saldo_anterior
            : null,
        saldo_restante:
          ticket.saldo_restante !== undefined
            ? ticket.saldo_restante
            : null,
        productos: detallePC.map((item) => {
          const cantidad = Number(item.cantidad || 0);
          const precio = Number(
            item.precio_unitario !== undefined
              ? item.precio_unitario
              : item.precio || 0
          );

          return {
            nombre:
              item.nombre ||
              item.producto_nombre ||
              item.descripcion ||
              "Producto",
            cantidad,
            precio,
            precio_unitario: precio,
            total: Number(
              item.total !== undefined
                ? item.total
                : item.subtotal !== undefined
                ? item.subtotal
                : cantidad * precio
            ),
          };
        }),
      };

      const controladorPuente = new AbortController();
      const timeoutPuente = window.setTimeout(
        () => controladorPuente.abort(),
        1800
      );

      try {
        const respuestaPuente = await fetch(
          "http://127.0.0.1:17321/print",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify(ticketPC),
            signal: controladorPuente.signal,
            cache: "no-store",
          }
        );

        if (respuestaPuente.ok) {
          console.log(
            "Ticket impreso directamente en EC-PM-5890X mediante puente local:",
            ticketPC
          );
          return;
        }

        console.warn(
          "Puente local respondió con error. Se usará impresión web de respaldo."
        );
      } finally {
        window.clearTimeout(timeoutPuente);
      }
    } catch (errorPuentePC) {
      console.warn(
        "Puente directo PC no disponible. Se usará impresión web de respaldo:",
        errorPuentePC
      );
    }

    const items = Array.isArray(ticket.detalle) ? ticket.detalle : [];
    const institucionNombre =
      ticket.institucion_nombre ||
      institucionActiva?.nombre ||
      "POS NUBE";

    const alumnoNombre =
      ticket.alumno_nombre ||
      "Consumidor final";

    const fechaVenta = ticket.created_at
      ? new Date(ticket.created_at)
      : new Date();

    const filasProductos = items
      .map((item) => {
        const cantidad = Number(item.cantidad || 0);
        const precio = Number(item.precio_unitario || 0);
        const total = Number(item.total || cantidad * precio);

        return `
          <tr>
            <td class="producto">
              ${escaparHtmlTicket(item.nombre || item.producto_nombre || "Producto")}
              <div class="cantidad">${cantidad} x $${precio.toFixed(2)}</div>
            </td>
            <td class="valor">$${total.toFixed(2)}</td>
          </tr>
        `;
      })
      .join("");

    const mostrarSaldo =
      ticket.saldo_anterior !== null &&
      ticket.saldo_anterior !== undefined;

    // ============================================================
    // TAMAÑO REAL DEL TICKET EN PC
    // La impresora EC-PM-5890X trabaja como ticketera térmica de 58 mm.
    // Calculamos también el alto aproximado para que Chrome NO genere
    // una hoja larga con gran espacio blanco debajo del comprobante.
    // ============================================================
    const cantidadProductosTicket = Math.max(1, items.length);
    // El alto final se calcula DESPUÉS de renderizar el ticket en el iframe.
    // Así evitamos que Chrome lo divida en dos páginas y también evitamos
    // desperdiciar una tira larga de papel en blanco.

    const html = `
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title> </title>
          <style>
            /* ============================================================
               TICKET PC 58 MM
               - Ancho real para la ticketera EC-PM-5890X.
               - Alto libre según el contenido real de la venta.
               - Sin longitud fija impuesta por el navegador.
               ============================================================ */
            @page {
              size: 58mm 120mm;
              margin: 0;
            }

            html,
            body {
              width: 58mm !important;
              min-width: 58mm !important;
              max-width: 58mm !important;
              height: auto !important;
              min-height: 0 !important;
              max-height: none !important;
              margin: 0 !important;
              padding: 0 !important;
              background: #ffffff;
              color: #000000;
              font-family: Arial, Helvetica, sans-serif;
              font-size: 9px;
              overflow: visible !important;
            }

            * {
              box-sizing: border-box;
            }

            .ticket {
              width: 50mm !important;
              max-width: 50mm !important;
              margin: 0 auto !important;
              padding: 1.5mm 1mm 1.5mm !important;
              break-inside: avoid;
              page-break-inside: avoid;
            }

            .centrado {
              text-align: center;
            }

            .titulo {
              font-size: 12px;
              font-weight: 800;
              margin-bottom: 1px;
            }

            .institucion {
              font-size: 10px;
              font-weight: 700;
            }

            .separador {
              border-top: 1px dashed #000;
              margin: 3px 0;
            }

            .datos {
              line-height: 1.25;
            }

            table {
              width: 100%;
              border-collapse: collapse;
            }

            td {
              vertical-align: top;
              padding: 1px 0;
            }

            .producto {
              width: 68%;
              padding-right: 3px;
              overflow-wrap: anywhere;
            }

            .cantidad {
              font-size: 8.5px;
            }

            .valor {
              width: 32%;
              text-align: right;
              white-space: nowrap;
              padding-right: 1mm;
            }

            .total {
              font-size: 12px;
              font-weight: 800;
            }

            .pie {
              margin-top: 3px;
              text-align: center;
              line-height: 1.25;
            }

            @media print {
              html,
              body {
                width: 58mm !important;
                min-width: 58mm !important;
                max-width: 58mm !important;
                margin: 0 !important;
                padding: 0 !important;
                overflow: hidden !important;
                height: auto !important;
              }

              .ticket {
                width: 50mm !important;
                max-width: 50mm !important;
                margin: 0 auto !important;
                page-break-after: avoid !important;
                break-after: avoid-page !important;
                page-break-before: avoid !important;
                break-before: avoid-page !important;
                page-break-inside: avoid !important;
                break-inside: avoid-page !important;
              }
            }
          </style>
        </head>
        <body>
          <div class="ticket">
            <div class="centrado">
              <div class="titulo">POS NUBE</div>
              <div class="institucion">${escaparHtmlTicket(institucionNombre)}</div>
            </div>

            <div class="separador"></div>

            <div class="datos">
              <div><strong>Orden:</strong> #${escaparHtmlTicket(ticket.id)}</div>
              <div><strong>Fecha:</strong> ${escaparHtmlTicket(
                fechaVenta.toLocaleString("es-EC")
              )}</div>
              <div><strong>Cliente:</strong> ${escaparHtmlTicket(alumnoNombre)}</div>
              ${
                ticket.alumno_codigo
                  ? `<div><strong>Cédula/Código:</strong> ${escaparHtmlTicket(
                      ticket.alumno_codigo
                    )}</div>`
                  : ""
              }
              <div><strong>Cajero:</strong> ${escaparHtmlTicket(
                ticket.operador_nombre ||
                  ticket.operador_correo ||
                  ticket.cajero ||
                  "Operador no registrado"
              )}</div>
            </div>

            <div class="separador"></div>

            <table>
              <tbody>
                ${filasProductos}
              </tbody>
            </table>

            <div class="separador"></div>

            <table>
              <tbody>
                <tr>
                  <td><strong>Subtotal</strong></td>
                  <td class="valor">$${Number(ticket.subtotal || 0).toFixed(2)}</td>
                </tr>
                <tr>
                  <td class="total">TOTAL</td>
                  <td class="valor total">$${Number(ticket.total || 0).toFixed(2)}</td>
                </tr>
                <tr>
                  <td><strong>Forma de pago</strong></td>
                  <td class="valor">${escaparHtmlTicket(
                    ticket.metodo_pago === "SALDO"
                      ? "SALDO DEL ALUMNO"
                      : ticket.metodo_pago || "EFECTIVO"
                  )}</td>
                </tr>
                ${
                  mostrarSaldo
                    ? `
                      <tr>
                        <td><strong>Saldo anterior</strong></td>
                        <td class="valor">$${Number(ticket.saldo_anterior || 0).toFixed(2)}</td>
                      </tr>
                      <tr>
                        <td><strong>Saldo restante</strong></td>
                        <td class="valor">$${Number(ticket.saldo_restante || 0).toFixed(2)}</td>
                      </tr>
                    `
                    : ""
                }
              </tbody>
            </table>

            ${
              ticket.observacion
                ? `
                  <div class="separador"></div>
                  <div><strong>Observación:</strong> ${escaparHtmlTicket(
                    ticket.observacion
                  )}</div>
                `
                : ""
            }

            <div class="separador"></div>

            <div class="pie">
              Gracias por su compra
              <br />
              Conserve este comprobante
            </div>
          </div>
        </body>
      </html>
    `;

    const iframe = document.createElement("iframe");
    iframe.setAttribute("title", "Impresión de ticket");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "1px";
    iframe.style.height = "1px";
    iframe.style.border = "0";
    iframe.style.opacity = "0";
    iframe.style.pointerEvents = "none";

    document.body.appendChild(iframe);

    const documento = iframe.contentWindow?.document;

    if (!documento || !iframe.contentWindow) {
      document.body.removeChild(iframe);
      alert("No se pudo abrir el servicio de impresión.");
      return;
    }

    documento.open();
    documento.write(html);
    documento.close();

    const ejecutarImpresion = () => {
      try {
        documento.title = "";
        const ticketElemento = documento.querySelector(".ticket");

        if (ticketElemento) {
          // Chrome trabaja aproximadamente a 96 dpi:
          // 1 mm = 96 / 25.4 px = 3.7795 px.
          const altoPx = Math.ceil(ticketElemento.getBoundingClientRect().height);
          const altoContenidoMm = altoPx / 3.7795275591;

          // Dejamos un pequeño margen de seguridad al final para que
          // TOTAL / forma de pago / pie nunca queden en una segunda hoja.
          const altoPaginaMm = Math.max(
            96,
            Math.ceil(altoContenidoMm + 6)
          );

          const estiloPagina = documento.createElement("style");
          estiloPagina.setAttribute("data-pos-ticket-page", "true");
          estiloPagina.textContent = `
            @page {
              size: 58mm ${altoPaginaMm}mm !important;
              margin: 0 !important;
            }

            html,
            body {
              width: 58mm !important;
              min-width: 58mm !important;
              max-width: 58mm !important;
              height: auto !important;
              min-height: 0 !important;
              max-height: none !important;
              margin: 0 !important;
              padding: 0 !important;
              overflow: hidden !important;
            }

            .ticket {
              page-break-inside: avoid !important;
              break-inside: avoid-page !important;
            }
          `;

          documento.head.appendChild(estiloPagina);

          console.log(
            "Ticket PC preparado:",
            {
              productos: cantidadProductosTicket,
              altoContenidoMm: Number(altoContenidoMm.toFixed(1)),
              altoPaginaMm,
            }
          );
        }

        iframe.contentWindow.focus();
        iframe.contentWindow.print();
      } catch (error) {
        console.error("Error imprimiendo ticket:", error);
        alert(
          "La venta quedó guardada, pero no se pudo iniciar la impresión. Puedes reimprimirla desde Consultar ventas."
        );
      } finally {
        window.setTimeout(() => {
          if (document.body.contains(iframe)) {
            document.body.removeChild(iframe);
          }
        }, 3500);
      }
    };

    window.setTimeout(ejecutarImpresion, 900);
  };

  const obtenerTicketVenta = async (ventaId) => {
    const token = localStorage.getItem("token");
    const institucionId = obtenerInstitucionActivaId();

    if (!token || !institucionId) {
      throw new Error("Sesión o institución no válida");
    }

    const respuesta = await fetch(
      `${API_URL}/api/ventas/${ventaId}/ticket?institucion_id=${institucionId}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    const data = await respuesta.json();

    if (!respuesta.ok) {
      throw new Error(
        data.message ||
          data.error ||
          "No se pudo obtener el ticket"
      );
    }

    return data.ticket || data;
  };

  const reimprimirTicketVenta = async (venta) => {
    try {
      const ticket = await obtenerTicketVenta(venta.id);
      imprimirTicketVenta(ticket);
    } catch (error) {
      console.error("Error reimprimiendo ticket:", error);
      alert(error.message || "No se pudo reimprimir el ticket.");
    }
  };

  const crearVenta = async (e) => {
  e.preventDefault();

  // Si ya se está procesando una venta, ignoramos cualquier submit repetido.
  if (ventaEnvioEnCursoRef.current) {
    return;
  }

  ventaEnvioEnCursoRef.current = true;

  try {
    const token = localStorage.getItem("token");
    const institucionId = obtenerInstitucionActivaId();

    if (!token || !institucionId) {
      alert("Sesión o institución no válida");
      return;
    }

    let accesoOperativoVenta = null;

    try {
      accesoOperativoVenta = JSON.parse(
        localStorage.getItem("accesoOperativo") || "null"
      );
    } catch (_error) {
      accesoOperativoVenta = null;
    }

    const accesoMismaInstitucion =
      Number(accesoOperativoVenta?.institucion_id || 0) ===
      Number(institucionId);

    const puntoAccesoId =
      accesoMismaInstitucion
        ? Number(accesoOperativoVenta?.punto_id || 0) || null
        : null;

    const puntoAccesoReal =
      puntoAccesoId
        ? (Array.isArray(puntosOperacion) ? puntosOperacion : []).find(
            (punto) => Number(punto?.id || 0) === Number(puntoAccesoId)
          ) || null
        : null;

    const ubicacionDesdeAcceso =
      String(
        puntoAccesoReal?.nombre ||
        accesoOperativoVenta?.punto_nombre ||
        ""
      ).trim();

    const ubicacionVentaActual = normalizarUbicacionFrontend(
      ubicacionDesdeAcceso ||
        localNuevaOrden ||
        "PRINCIPAL",
      institucionId
    );

    const puntoVentaPorNombre =
      (Array.isArray(puntosOperacion) ? puntosOperacion : []).find(
        (punto) =>
          normalizarUbicacionFrontend(
            punto?.nombre || "",
            institucionId
          ) === ubicacionVentaActual
      ) || null;

    // Para CAJERO / ENCARGADO_LOCAL el punto elegido al iniciar sesión manda.
    // Si la institución tiene UN SOLO punto operativo real (por ejemplo FEUE -> BAR),
    // recuperamos ese punto automáticamente cuando una sesión antigua no conserva
    // punto_id. No hacemos esta recuperación en instituciones con varios puntos,
    // para no mezclar BAR PRINCIPAL / KIOSKO u otras ubicaciones.
    const puntosOperacionVentaValidos =
      (Array.isArray(puntosOperacion) ? puntosOperacion : [])
        .filter(
          (punto) =>
            Number(punto?.id || 0) > 0 &&
            String(punto?.nombre || "").trim()
        );

    const puntoUnicoOperativo =
      !puntoAccesoId && puntosOperacionVentaValidos.length === 1
        ? puntosOperacionVentaValidos[0]
        : null;

    const rolVentaActual = normalizarRol(usuario?.rol);

    const puntoVentaId =
      puntoAccesoId ||
      Number(puntoUnicoOperativo?.id || 0) ||
      (
        ["ADMIN", "SUPER_ADMIN"].includes(rolVentaActual)
          ? Number(puntoVentaPorNombre?.id || 0)
          : 0
      ) ||
      null;

    if (
      ["CAJERO", "ENCARGADO_LOCAL"].includes(rolVentaActual) &&
      !puntoVentaId
    ) {
      alert(
        "La sesión operativa no tiene una ubicación válida. Cierra sesión y vuelve a ingresar seleccionando el local/punto."
      );
      return;
    }

    const itemsLimpios = ventaItems
      .map((item) => {
        const producto = productosActivos.find(
          (p) => Number(p.id) === Number(item.producto_id)
        );

        return {
          producto_id: Number(item.producto_id),
          cantidad: Number(item.cantidad || 0),
          ubicacion_stock: producto
            ? ubicacionStockVentaProducto(producto, ubicacionVentaActual)
            : normalizarUbicacionFrontend(ubicacionVentaActual, institucionId),
        };
      })
      .filter(
        (item) =>
          item.producto_id > 0 &&
          item.cantidad > 0
      );

    if (itemsLimpios.length === 0) {
      alert("Debes agregar al menos un producto válido");
      return;
    }

    // Validar stock
    for (const item of itemsLimpios) {
      const producto = productosActivos.find(
        (p) => Number(p.id) === Number(item.producto_id)
      );

      if (!producto) {
        alert("Uno de los productos ya no existe.");
        return;
      }

      const precioProducto = Number(producto.precio || 0);

      if (
        !Number.isFinite(precioProducto) ||
        precioProducto <= 0
      ) {
        alert(
          `${producto.nombre}: no se puede vender porque su precio es $0.00 o inválido.`
        );
        return;
      }

      const stockDisponible = stockDisponibleVentaProducto(
        producto,
        ubicacionVentaActual
      );

      if (stockDisponible < 1) {
        alert(
          `${producto.nombre}: no tiene stock disponible en ${
            ubicacionVentaActual || "esta ubicación"
          }.`
        );
        return;
      }

      if (
        !Number.isInteger(Number(item.cantidad)) ||
        Number(item.cantidad) < 1
      ) {
        alert(
          `${producto.nombre}: la cantidad debe ser un número entero desde 1.`
        );
        return;
      }

      if (Number(item.cantidad) > stockDisponible) {
        alert(
          `${producto.nombre}: solo hay ${stockDisponible} unidades disponibles`
        );
        return;
      }
    }

    if (!Number.isFinite(Number(totalVentaCalculado)) || Number(totalVentaCalculado) <= 0) {
      alert("No se puede crear una orden con total $0.00.");
      return;
    }

    const pagaConSaldo =
      ventaForm.metodo_pago === "RECARGA";
    const pagaConCredito =
      ventaForm.metodo_pago === "CREDITO";
    const pagaConCreditoProfesor =
      ventaForm.metodo_pago === "CREDITO_PROFESOR";
    const requiereAlumno = pagaConSaldo || pagaConCredito;

    if (requiereAlumno && !ventaForm.alumno_id) {
      alert("Debes seleccionar un alumno.");
      return;
    }

    // Validar saldo
    if (pagaConSaldo && alumnoVentaSeleccionado) {
      const saldo = Number(
        alumnoVentaSeleccionado.saldo || 0
      );

      if (totalVentaCalculado > saldo) {
        alert(
          `Saldo insuficiente.\nDisponible: ${formatearMoneda(
            saldo
          )}`
        );
        return;
      }
    }

    if (pagaConCreditoProfesor) {
      if (!ventaForm.profesor_id || !profesorVentaSeleccionado) {
        alert("Debes seleccionar un profesor.");
        return;
      }

      const puedeComprarPorPagar =
        profesorVentaSeleccionado.registrar_compras_por_pagar === true ||
        profesorVentaSeleccionado.compras_por_pagar_habilitadas === true;

      if (!puedeComprarPorPagar) {
        alert(
          "Este profesor tiene Registrar compras por pagar en NO. Cambia a SÍ desde Profesores para permitir el consumo a cuenta."
        );
        return;
      }
    }

    if (pagaConCredito && alumnoVentaSeleccionado) {
      const habilitado =
        alumnoVentaSeleccionado.credito_habilitado === true;
      const limite = Number(
        alumnoVentaSeleccionado.limite_credito || 0
      );
      const utilizado = Number(
        alumnoVentaSeleccionado.credito_utilizado || 0
      );
      const disponible = Math.max(0, limite - utilizado);

      if (!habilitado) {
        alert("El crédito no está habilitado para este alumno.");
        return;
      }

      if (totalVentaCalculado > disponible) {
        alert(
          `Crédito insuficiente.
Disponible: ${formatearMoneda(
            disponible
          )}`
        );
        return;
      }
    }

    const payload = {
      institucion_id: Number(institucionId),
      alumno_id: requiereAlumno
        ? Number(ventaForm.alumno_id)
        : null,
      profesor_id: pagaConCreditoProfesor
        ? Number(ventaForm.profesor_id)
        : null,
      metodo_pago: pagaConSaldo
        ? "SALDO"
        : pagaConCredito
        ? "CREDITO"
        : pagaConCreditoProfesor
        ? "CREDITO_PROFESOR"
        : ventaForm.metodo_pago,
      items: itemsLimpios,
      observacion:ventaForm.observacion?.trim()||"",
      ubicacion:ubicacionVentaActual,
      punto_id: puntoVentaId,
      jornada_id:null,
    };

    // ============================================================
    // PROTECCIÓN REAL CONTRA DOBLE VENTA
    // ============================================================
    if (!ventaRequestIdRef.current) {
      ventaRequestIdRef.current =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `VENTA-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
    }

    const requestIdVenta = ventaRequestIdRef.current;
    payload.request_id = requestIdVenta;

    setVentaProcesando(true);
    setMensajeVentaRapida("Procesando venta... no vuelva a pulsar.");

    const res = await fetch(`${API_URL}/api/ventas`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json();

    if (!res.ok) {
      // En 4xx el backend rechazó la orden de forma definitiva y puede
      // generarse una nueva clave al corregirla. En 5xx conservamos la misma
      // clave porque la respuesta puede ser ambigua; reintentar seguirá siendo
      // idempotente y nunca debe crear una segunda venta.
      if (Number(res.status || 0) < 500) {
        ventaRequestIdRef.current = null;
      }
      setMensajeVentaRapida("");
      alert(
        data.error ||
          data.message ||
          "Error creando venta"
      );
      return;
    }

    // Confirmación definitiva: la siguiente orden usa una nueva clave.
    ventaRequestIdRef.current = null;

    // ============================================================
    // IMPRESIÓN AUTOMÁTICA DESPUÉS DE CONFIRMAR LA VENTA
    // ============================================================
    // Nunca se intenta imprimir antes de que el backend confirme la venta.
    // Si el POST ya devuelve ticket, se usa directamente.
    // Si no lo devuelve, se consulta por el ID recién creado.
    let ticketVenta = data.ticket || null;

    if (!ticketVenta) {
      const ventaIdCreada =
        data.venta?.id ||
        data.id ||
        data.venta_id ||
        data.ventaId ||
        null;

      if (ventaIdCreada) {
        try {
          ticketVenta = await obtenerTicketVenta(ventaIdCreada);
        } catch (errorTicket) {
          console.error(
            "Venta guardada, pero no se pudo obtener el ticket para imprimir:",
            errorTicket
          );
        }
      }
    }

    // Si el backend no devuelve un ticket completo, construimos uno aquí
    // usando exactamente los datos de la orden que YA fue confirmada.
    // Así la impresión del iMin no depende del formato de respuesta del backend.
    if (!ticketVenta) {
      const nombreAlumno = alumnoVentaSeleccionado
        ? `${alumnoVentaSeleccionado.nombres || ""} ${
            alumnoVentaSeleccionado.apellidos || ""
          }`.trim()
        : "";

      const nombreProfesor = profesorVentaSeleccionado
        ? `${profesorVentaSeleccionado.nombres || ""} ${
            profesorVentaSeleccionado.apellidos || ""
          }`.trim()
        : "";

      const detalleLocal = itemsLimpios.map((item) => {
        const producto = productosActivos.find(
          (p) => Number(p.id) === Number(item.producto_id)
        );

        const cantidad = Number(item.cantidad || 0);
        const precio = Number(producto?.precio || 0);

        return {
          producto_id: item.producto_id,
          nombre: producto?.nombre || `Producto #${item.producto_id}`,
          producto_nombre: producto?.nombre || `Producto #${item.producto_id}`,
          cantidad,
          precio,
          precio_unitario: precio,
          subtotal: cantidad * precio,
          total: cantidad * precio,
        };
      });

      const saldoAnteriorAlumno = Number(
        alumnoVentaSeleccionado?.saldo || 0
      );

      ticketVenta = {
        id:
          data.venta?.id ||
          data.id ||
          data.venta_id ||
          data.ventaId ||
          "",
        institucion_nombre:
          institucionActiva?.nombre || "POS NUBE",
        fecha: new Date().toISOString(),
        alumno_nombre:
          nombreAlumno ||
          nombreProfesor ||
          "Consumidor final",
        cliente:
          nombreAlumno ||
          nombreProfesor ||
          "Consumidor final",
        metodo_pago: payload.metodo_pago,
        total: Number(totalVentaCalculado || 0),
        subtotal: Number(totalVentaCalculado || 0),
        observacion: payload.observacion || "",
        detalle: detalleLocal,
        productos: detalleLocal,
        saldo_anterior:
          pagaConSaldo && alumnoVentaSeleccionado
            ? saldoAnteriorAlumno
            : undefined,
        saldo_restante:
          pagaConSaldo && alumnoVentaSeleccionado
            ? Math.max(
                0,
                saldoAnteriorAlumno -
                  Number(totalVentaCalculado || 0)
              )
            : undefined,
      };

      console.log(
        "Ticket construido localmente para impresión:",
        ticketVenta
      );
    }

    // La impresión se intenta siempre después de que el backend confirmó la venta.
    imprimirTicketVenta(ticketVenta);

    // ============================================================
    // BOOSTER DE VENTAS - ALTA CONCURRENCIA
    // ============================================================
    // La venta YA fue confirmada por PostgreSQL. Actualizamos localmente
    // lo necesario para que la siguiente venta no dependa de nuevas consultas.
    //
    // IMPORTANTE:
    // Antes se lanzaban 6 solicitudes al backend inmediatamente después
    // de CADA venta. En horas pico esas solicitudes se acumulaban y competían
    // con el siguiente POST /api/ventas. Ahora se agrupan: solo se hace una
    // sincronización completa cuando pasan 1.8 s sin una nueva venta.
    // ============================================================

    const detalleConfirmado = Array.isArray(data?.detalle) ? data.detalle : [];

    if (detalleConfirmado.length > 0) {
      setExistenciasInventario((prev) =>
        (Array.isArray(prev) ? prev : []).map((existencia) => {
          const item = detalleConfirmado.find(
            (detalle) =>
              Number(detalle?.producto_id) === Number(existencia?.producto_id) &&
              normalizarUbicacionFrontend(
                detalle?.ubicacion_stock || detalle?.ubicacion || "",
                institucionId
              ) ===
                normalizarUbicacionFrontend(
                  existencia?.ubicacion || "",
                  institucionId
                )
          );

          if (!item || item.stock_nuevo === undefined || item.stock_nuevo === null) {
            return existencia;
          }

          return {
            ...existencia,
            stock: Number(item.stock_nuevo || 0),
          };
        })
      );
    }

    if (alumnoVentaSeleccionado && requiereAlumno) {
      const alumnoIdActual = Number(alumnoVentaSeleccionado.id);

      setAlumnos((prev) =>
        (Array.isArray(prev) ? prev : []).map((alumnoItem) => {
          if (Number(alumnoItem?.id) !== alumnoIdActual) return alumnoItem;

          return {
            ...alumnoItem,
            saldo: pagaConSaldo
              ? Math.max(
                  0,
                  Number(alumnoItem?.saldo || 0) -
                    Number(totalVentaCalculado || 0)
                )
              : Number(alumnoItem?.saldo || 0),
            credito_utilizado: pagaConCredito
              ? Number(alumnoItem?.credito_utilizado || 0) +
                Number(totalVentaCalculado || 0)
              : Number(alumnoItem?.credito_utilizado || 0),
          };
        })
      );
    }

    if (refrescoPostVentaTimerRef.current) {
      window.clearTimeout(refrescoPostVentaTimerRef.current);
    }

    refrescoPostVentaTimerRef.current = window.setTimeout(() => {
      refrescoPostVentaTimerRef.current = null;

      // Sincronización de respaldo cuando ya pasó el pico inmediato de caja.
      // Stock y saldo del alumno ya fueron actualizados localmente arriba.
      // Evitamos que una descarga completa de alumnos compita con el siguiente
      // POST /api/ventas durante la fila de atención.
      void Promise.allSettled([
        cargarVentas(),
        cargarProductos(),
        cargarExistenciasInventario(),
        cargarAlumnos(),
        cargarProfesores(),
        cargarResumen(),
      ]).catch((errorRefresco) => {
        console.error(
          "Venta guardada; error sincronizando datos después del flujo rápido:",
          errorRefresco
        );
      });
    }, 6000);

    // Si la venta fue iniciada desde la ficha del alumno,
    // NO regresamos a la ficha. Dejamos al mismo alumno seleccionado
    // y la pantalla de Crear orden lista para registrar la siguiente venta.
    if (
      alumnoDetalle &&
      Number(alumnoDetalle.id) ===
        Number(ventaForm.alumno_id)
    ) {
      const alumnoIdActual = Number(ventaForm.alumno_id);

      setAlumnoDetalle((prev) => {
        if (!prev) return prev;

        return {
          ...prev,
          saldo:
            pagaConSaldo
              ? Math.max(
                  0,
                  Number(prev.saldo || 0) -
                    Number(totalVentaCalculado || 0)
                )
              : Number(prev.saldo || 0),
          credito_utilizado:
            pagaConCredito
              ? Number(prev.credito_utilizado || 0) +
                Number(totalVentaCalculado || 0)
              : Number(prev.credito_utilizado || 0),
        };
      });

      // Limpiamos solamente los datos de la orden.
      // Se conserva el alumno para poder seguir vendiéndole sin volver a buscarlo.
      setVentaItems([]);
      setVentaForm({
        alumno_id: String(alumnoIdActual),
        profesor_id: "",
        metodo_pago: "RECARGA",
        observacion: "",
      });
      setCodigoBarraNuevaOrden("");
      setBusquedaProductoNuevaOrden("");
      setCategoriaNuevaOrden("TODOS");
      setBusquedaUsuarioNuevaOrden("");
      setModoNuevaOrden("identificar");
      setTipoUsuarioNuevaOrden("ESTUDIANTE");
      setLocalNuevaOrden(
        jornadaActiva?.punto_nombre || localNuevaOrden || "PRINCIPAL"
      );
      setFechaNuevaOrden(new Date().toISOString().slice(0, 10));

      setVista("ventas");
      setVistaVentasInterna("registrar");
    } else {
      // FLUJO RÁPIDO DE CAJA:
      // después de guardar/imprimir una orden normal,
      // limpiar todo y dejar inmediatamente otra Nueva Orden lista.
      limpiarFormularioVenta();
      setVista("ventas");
      setVistaVentasInterna("registrar");
      setBusquedaUsuarioNuevaOrden("");
      setBusquedaProductoNuevaOrden("");
      setCodigoBarraNuevaOrden("");
      setCategoriaNuevaOrden("TODOS");
      setModoNuevaOrden("consumidor_final");
      setTipoUsuarioNuevaOrden("TODOS");
    }

    setEfectivoRecibidoNuevaOrden("");

    const ventaConfirmadaId =
      data?.venta?.id || data?.id || data?.venta_id || data?.ventaId || "";
    const mensajeExito = ventaConfirmadaId
      ? `✓ Venta #${ventaConfirmadaId} registrada. Nueva orden lista.`
      : "✓ Venta registrada. Nueva orden lista.";

    setMensajeVentaRapida(mensajeExito);

    if (mensajeVentaRapidaTimerRef.current) {
      window.clearTimeout(mensajeVentaRapidaTimerRef.current);
    }

    mensajeVentaRapidaTimerRef.current = window.setTimeout(() => {
      setMensajeVentaRapida((actual) =>
        actual === mensajeExito ? "" : actual
      );
      mensajeVentaRapidaTimerRef.current = null;
    }, 1800);
  } catch (error) {
    console.error("Error creando venta:", error);
    setMensajeVentaRapida(
      "No se recibió confirmación. Revise antes de volver a intentar."
    );
    alert(
      "No se recibió confirmación de la venta. Si fue un corte de red, vuelva a intentar una sola vez: el sistema evitará duplicarla."
    );
  } finally {
    // Con idempotencia en backend basta un margen corto contra eventos
    // táctiles residuales del mismo gesto.
    window.setTimeout(() => {
      ventaEnvioEnCursoRef.current = false;
      ventaRapidaBloqueadaRef.current = false;
      setVentaProcesando(false);
    }, 300);
  }
};

  useEffect(() => {
    if (usuario) {
      setCuentaForm((prev) => ({
        ...prev,
        correo: usuario.correo || "",
      }));
    }
  }, [usuario]);

  useEffect(() => {
    const id = normalizarInstitucionId(usuario?.institucion_id);

    if (id) {
      setInstitucionSeleccionadaId(id);
      localStorage.setItem("institucionSeleccionadaId", String(id));
    }
  }, [usuario]);

  useEffect(() => {
    if (esRolPortal) return;

    const actualizarBancos = () => {
      cargarCuentasBancarias();
    };

    window.addEventListener(
      "posnube:bancos-actualizados",
      actualizarBancos
    );

    return () => {
      window.removeEventListener(
        "posnube:bancos-actualizados",
        actualizarBancos
      );
    };
  }, [usuario, institucionSeleccionadaId]);

  useEffect(() => {
    if (usuario && !esRolPortal) {
      cargarResumen();
      cargarProductos();
      cargarAlumnos();
      cargarProfesores();
      cargarRecargas();
      cargarCuentasBancarias();
      cargarVentas();
    }
  }, [usuario, institucionSeleccionadaId]);

 useEffect(() => {
  if (!usuario || esRolPortal) return;

  if (vista === "productos" || vista === "ventas") {
    cargarProductos();
  }

  if (vista === "inventario") {
    cargarExistenciasInventario();
  }

  if (vista === "alumnos" || vista === "recargas" || vista === "ventas") {
    cargarAlumnos();

    if (vista === "alumnos") {
      cargarCuentasBancarias();
    }
  }

  if (vista === "profesores") {
    cargarProfesores();
  }

  if (vista === "dashboard" || vista === "reportes") {
    cargarResumen();
  }

  if (vista === "recargas" || vista === "reportes") {
    cargarRecargas();
    cargarCuentasBancarias();
  }

  if (
    vista === "ventas" ||
    vista === "reportes" ||
    vista === "reporte_productos" ||
    vista === "reporte_productos_dia"
  ) {
    cargarVentas();
  }

  if (
    vista === "reporte_productos" ||
    vista === "reporte_productos_dia"
  ) {
    cargarProductos();
  }

  // 🔵 abrir menú comidas
  if (vista === "productos" || vista === "inventario") {
    setMenuComidasAbierto(true);
  }

  // 🔵 abrir menú ventas
  if (vista === "ventas") {
    setMenuVentasAbierto(true);
  }

  // 🔵 abrir menú reportes
  if (
    vista === "reportes" ||
    vista === "reporte_cierre" ||
    vista === "reporte_productos" ||
    vista === "reporte_productos_dia"
  ) {
    setMenuReportesAbierto(true);
  }

}, [vista]);

  const cargarEgresos = async () => {
    try {
      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();
      if (!token || !institucionId) return;

      const params = new URLSearchParams({
        institucion_id: String(institucionId),
      });
      if (egresosFiltros.fecha_inicio) params.set("fecha_inicio", egresosFiltros.fecha_inicio);
      if (egresosFiltros.fecha_fin) params.set("fecha_fin", egresosFiltros.fecha_fin);

      const respuesta = await fetch(`${API_URL}/api/egresos?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await respuesta.json();
      if (!respuesta.ok) throw new Error(data.message || data.error || "No se pudieron cargar los egresos");
      const listaEgresos = Array.isArray(data) ? data : [];
      setEgresosDiarios(listaEgresos);
      setEgresosSeleccionadosBorrar((actuales) =>
        actuales.filter((id) => listaEgresos.some((egreso) => Number(egreso.id) === Number(id)))
      );
    } catch (error) {
      console.error("Error cargando egresos:", error);
      alert(error.message || "No se pudieron cargar los egresos.");
    }
  };

  const obtenerEgresosFiltrados = () => {
    const texto = String(egresosFiltros.texto || "").toLowerCase();

    return egresosDiarios.filter((egreso) => {
      const fechaISO = normalizarFechaISO(egreso.fecha);

      const cumpleInicio =
        !egresosFiltros.fecha_inicio ||
        (fechaISO && fechaISO >= egresosFiltros.fecha_inicio);

      const cumpleFin =
        !egresosFiltros.fecha_fin ||
        (fechaISO && fechaISO <= egresosFiltros.fecha_fin);

      const cumpleTexto =
        !texto ||
        String(egreso.negocio || "").toLowerCase().includes(texto) ||
        String(
          egreso.usuario_nombre ||
          egreso.usuario ||
          ""
        ).toLowerCase().includes(texto) ||
        String(egreso.nombre_egreso || "").toLowerCase().includes(texto) ||
        String(egreso.descripcion || "").toLowerCase().includes(texto) ||
        String(egreso.numero_factura || "").toLowerCase().includes(texto) ||
        String(egreso.tipo_documento || "").toLowerCase().includes(texto) ||
        String(egreso.tipo_egreso || "").toLowerCase().includes(texto);

      return cumpleInicio && cumpleFin && cumpleTexto;
    });
  };

  const exportarEgresosExcel = () => {
    try {
      const filas = obtenerEgresosFiltrados();

      if (!filas.length) {
        alert("No hay egresos para exportar con los filtros actuales.");
        return;
      }

      // Cada dato sale en su propia columna.
      const datos = filas.map((egreso) => ({
        LOCAL: egreso.negocio || "",
        OPERADOR:
          egreso.usuario_nombre ||
          egreso.usuario ||
          "",
        FECHA: formatearSoloFecha(egreso.fecha),
        PROVEEDOR: egreso.nombre_egreso || "",
        TOTAL: Number(egreso.total || 0),
        DESCRIPCION: egreso.descripcion || "",
        ESTADO: egreso.estado || "",
        NUMERO_DOCUMENTO: egreso.numero_factura || "",
        TIPO_DOCUMENTO: String(
          egreso.tipo_documento || "FACTURA"
        ).replace(/_/g, " "),
        TIPO_EGRESO: egreso.tipo_egreso || "Efectivo",
      }));

      const worksheet = XLSX.utils.json_to_sheet(datos);

      worksheet["!cols"] = [
        { wch: 16 }, // LOCAL
        { wch: 24 }, // OPERADOR
        { wch: 13 }, // FECHA
        { wch: 30 }, // PROVEEDOR
        { wch: 12 }, // TOTAL
        { wch: 36 }, // DESCRIPCION
        { wch: 12 }, // ESTADO
        { wch: 24 }, // NUMERO DOCUMENTO
        { wch: 22 }, // TIPO DOCUMENTO
        { wch: 16 }, // TIPO EGRESO
      ];

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Egresos");

      const desde = egresosFiltros.fecha_inicio || "todos";
      const hasta = egresosFiltros.fecha_fin || "todos";

      XLSX.writeFile(
        workbook,
        `egresos_${desde}_${hasta}.xlsx`
      );
    } catch (error) {
      console.error("Error exportando egresos a Excel:", error);
      alert("No se pudo exportar el archivo Excel.");
    }
  };

  const exportarEgresosPDF = () => {
    try {
      const filas = obtenerEgresosFiltrados();

      if (!filas.length) {
        alert("No hay egresos para exportar con los filtros actuales.");
        return;
      }

      const escapar = (valor) =>
        String(valor ?? "")
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;");

      const totalGeneral = filas.reduce(
        (suma, egreso) => suma + Number(egreso.total || 0),
        0
      );

      const filasHtml = filas
        .map(
          (egreso) => `
            <tr>
              <td>${escapar(egreso.negocio || "")}</td>
              <td>${escapar(
                egreso.usuario_nombre ||
                egreso.usuario ||
                ""
              )}</td>
              <td>${escapar(formatearSoloFecha(egreso.fecha))}</td>
              <td>${escapar(egreso.nombre_egreso || "")}</td>
              <td class="num">$${Number(egreso.total || 0).toFixed(2)}</td>
              <td>${escapar(egreso.descripcion || "")}</td>
              <td>${escapar(egreso.estado || "")}</td>
              <td>${escapar(egreso.numero_factura || "")}</td>
              <td>${escapar(
                String(egreso.tipo_documento || "FACTURA").replace(/_/g, " ")
              )}</td>
              <td>${escapar(egreso.tipo_egreso || "Efectivo")}</td>
            </tr>
          `
        )
        .join("");

      const ventana = window.open("", "_blank", "width=1200,height=800");

      if (!ventana) {
        alert(
          "El navegador bloqueó la ventana del PDF. Habilita ventanas emergentes para POS NUBE."
        );
        return;
      }

      ventana.document.write(`
        <!doctype html>
        <html>
          <head>
            <meta charset="utf-8" />
            <title>Reporte de egresos</title>
            <style>
              @page { size: A4 landscape; margin: 10mm; }
              * { box-sizing: border-box; }
              body {
                font-family: Arial, sans-serif;
                color: #111827;
                margin: 0;
                font-size: 10px;
              }
              h1 { margin: 0 0 6px; font-size: 20px; }
              .meta { margin-bottom: 12px; color: #475569; }
              table {
                width: 100%;
                border-collapse: collapse;
                table-layout: fixed;
              }
              th, td {
                border: 1px solid #cbd5e1;
                padding: 5px;
                vertical-align: top;
                overflow-wrap: anywhere;
              }
              th {
                background: #f1f5f9;
                font-weight: 700;
              }
              .num { text-align: right; white-space: nowrap; }
              .total {
                margin-top: 10px;
                text-align: right;
                font-size: 13px;
                font-weight: 700;
              }
              @media print {
                body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
              }
            </style>
          </head>
          <body>
            <h1>Reporte de Egresos Diarios</h1>
            <div class="meta">
              Fecha inicial: ${escapar(egresosFiltros.fecha_inicio || "Todas")}
              &nbsp;&nbsp;|&nbsp;&nbsp;
              Fecha final: ${escapar(egresosFiltros.fecha_fin || "Todas")}
            </div>

            <table>
              <thead>
                <tr>
                  <th>Local</th>
                  <th>Operador</th>
                  <th>Fecha</th>
                  <th>Proveedor</th>
                  <th>Total</th>
                  <th>Descripción</th>
                  <th>Estado</th>
                  <th>N.º documento</th>
                  <th>Tipo documento</th>
                  <th>Tipo egreso</th>
                </tr>
              </thead>
              <tbody>${filasHtml}</tbody>
            </table>

            <div class="total">
              TOTAL EGRESOS: $${totalGeneral.toFixed(2)}
            </div>

            <script>
              window.onload = function () {
                setTimeout(function () {
                  window.print();
                }, 250);
              };
            </script>
          </body>
        </html>
      `);

      ventana.document.close();
    } catch (error) {
      console.error("Error preparando PDF de egresos:", error);
      alert("No se pudo preparar el reporte PDF.");
    }
  };

  const guardarEgreso = async () => {
    if (egresoEnvioEnCursoRef.current) return;
    egresoEnvioEnCursoRef.current = true;
    try {
      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();
      const total = Number(egresoForm.total || 0);
      if (!institucionId || !token) throw new Error("Sesión inválida");
      if (!egresoForm.fecha || !egresoForm.nombre_egreso || total <= 0) {
        alert("Fecha, proveedor y total mayor a cero son obligatorios.");
        return;
      }

      if (!egresoForm.tipo_documento) {
        alert("Selecciona el tipo de documento.");
        return;
      }

      let accesoOperativoEgreso = null;
      try {
        accesoOperativoEgreso = JSON.parse(
          localStorage.getItem("accesoOperativo") || "null"
        );
      } catch (_error) {
        accesoOperativoEgreso = null;
      }

      const puntoEgresoId = Number(accesoOperativoEgreso?.punto_id || 0) || null;
      const puntoEgresoNombre =
        String(
          accesoOperativoEgreso?.punto_nombre ||
          puntoInventarioSeleccionado ||
          localNuevaOrden ||
          ""
        ).trim() || null;

      const url = editandoEgresoId
        ? `${API_URL}/api/egresos/${editandoEgresoId}`
        : `${API_URL}/api/egresos`;
      const respuesta = await fetch(url, {
        method: editandoEgresoId ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...egresoForm,
          negocio: obtenerLocalEgresoPorInstitucion(institucionId),
          institucion_id: Number(institucionId),
          total,
          punto_id: puntoEgresoId,
          punto_nombre: puntoEgresoNombre,
          // Los egresos de caja siempre afectan efectivo.
          tipo_egreso: "Efectivo",
        }),
      });
      const data = await leerRespuestaOperacionMonetaria(
        respuesta,
        "Registro de egreso"
      );
      if (!respuesta.ok) throw new Error(data.message || data.error || "No se pudo guardar el egreso");

      setEgresoForm({
        negocio: obtenerLocalEgresoPorInstitucion(institucionId),
        fecha: "", nombre_egreso: "",
        proveedor_id: "", proveedor_nombre: "", total: "",
        descripcion: "", estado: "ACTIVO", numero_factura: "",
        tipo_documento: "FACTURA", tipo_egreso: "Efectivo",
      });
      setEditandoEgresoId(null);
      setMostrarCrearEgreso(false);
      try {
        await cargarEgresos();
      } catch (errorRefresco) {
        console.warn("Egreso confirmado; error actualizando listado:", errorRefresco);
      }
      alert(editandoEgresoId ? "Egreso actualizado correctamente." : "Egreso guardado correctamente.");
    } catch (error) {
      console.error("Error guardando egreso:", error);
      alert(error.message || "No se pudo guardar el egreso.");
    } finally {
      egresoEnvioEnCursoRef.current = false;
    }
  };

  const esAdminEgresos =
    ["ADMIN", "SUPER_ADMIN"].includes(normalizarRol(usuario?.rol));

  const eliminarEgreso = async (egreso) => {
    if (!esAdminEgresos) {
      alert("Solo ADMIN puede eliminar egresos.");
      return;
    }
    if (!window.confirm("¿Deseas eliminar este egreso de prueba?")) return;
    try {
      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();
      const respuesta = await fetch(`${API_URL}/api/egresos/${egreso.id}`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ institucion_id: Number(institucionId) }),
      });
      const data = await respuesta.json();
      if (!respuesta.ok) throw new Error(data.message || data.error || "No se pudo eliminar");
      setEgresosSeleccionadosBorrar((actuales) =>
        actuales.filter((id) => Number(id) !== Number(egreso.id))
      );
      await cargarEgresos();
    } catch (error) {
      alert(error.message || "No se pudo eliminar el egreso.");
    }
  };

  const alternarEgresoSeleccionadoBorrar = (id) => {
    if (!esAdminEgresos) return;
    const numero = Number(id);
    setEgresosSeleccionadosBorrar((actuales) =>
      actuales.some((actual) => Number(actual) === numero)
        ? actuales.filter((actual) => Number(actual) !== numero)
        : [...actuales, numero]
    );
  };

  const seleccionarTodosEgresosVisibles = () => {
    if (!esAdminEgresos) return;
    const idsVisibles = obtenerEgresosFiltrados().map((egreso) => Number(egreso.id));
    const todosMarcados =
      idsVisibles.length > 0 &&
      idsVisibles.every((id) =>
        egresosSeleccionadosBorrar.some((actual) => Number(actual) === id)
      );

    setEgresosSeleccionadosBorrar((actuales) => {
      if (todosMarcados) {
        return actuales.filter((id) => !idsVisibles.includes(Number(id)));
      }
      return Array.from(new Set([...actuales.map(Number), ...idsVisibles]));
    });
  };

  const eliminarEgresosSeleccionados = async () => {
    if (!esAdminEgresos) {
      alert("Solo ADMIN puede eliminar egresos.");
      return;
    }

    const ids = Array.from(
      new Set(egresosSeleccionadosBorrar.map(Number).filter((id) => id > 0))
    );
    if (!ids.length) {
      alert("Selecciona al menos un egreso.");
      return;
    }

    if (
      !window.confirm(
        `¿Eliminar ${ids.length} egreso(s) seleccionado(s)? Esta acción es solo para limpiar registros de prueba.`
      )
    ) return;

    try {
      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();
      const respuesta = await fetch(`${API_URL}/api/egresos/eliminar-seleccionados`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          institucion_id: Number(institucionId),
          ids,
        }),
      });
      const data = await respuesta.json();
      if (!respuesta.ok) {
        throw new Error(data.message || data.error || "No se pudieron eliminar los egresos");
      }

      setEgresosSeleccionadosBorrar([]);
      await cargarEgresos();
      alert(`${Number(data.eliminados || ids.length)} egreso(s) eliminado(s) correctamente.`);
    } catch (error) {
      alert(error.message || "No se pudieron eliminar los egresos seleccionados.");
    }
  };

  const cargarResumenCierre = async (
    fecha = cierreForm.fecha,
    cajaForzada = null
  ) => {
    if (!fecha) return;

    try {
      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();

      // POS NUBE SIN JORNADAS: el cierre usa operador + punto + movimientos.
      const cajaObjetivo =
        cajaForzada ||
        jornadaCierreSeleccionada ||
        (Array.isArray(cajasPendientesCierre)
          ? cajasPendientesCierre.find(
              (fila) =>
                Number(fila?.usuario_id || fila?.operador_id || 0) ===
                Number(usuario?.id || 0)
            )
          : null) ||
        null;
      const operadorId = Number(
        cajaObjetivo?.operador_id ||
        cajaObjetivo?.usuario_id ||
        usuario?.id ||
        0
      );
      const puntoId = Number(cajaObjetivo?.punto_id || 0);
      const puntoNombre = encodeURIComponent(
        String(
          cajaObjetivo?.punto_nombre ||
          localNuevaOrden ||
          "PRINCIPAL"
        )
      );

      const respuesta = await fetch(
        `${API_URL}/api/cierres/resumen?institucion_id=${institucionId}&fecha=${fecha}&operador_id=${operadorId}&punto_id=${puntoId}&punto_nombre=${puntoNombre}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const data = await respuesta.json();
      if (!respuesta.ok) throw new Error(data.error || data.message || "No se pudo calcular el cierre");
      setResumenCierreServidor(data);
    } catch (error) {
      console.error("Error cargando resumen de cierre:", error);
      alert(error.message || "No se pudo calcular el cierre.");
    }
  };

  const cargarCierres = async () => {
    try {
      setCargandoCierres(true);

      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();

      if (!token || !institucionId) {
        setCierresCaja([]);
        setCajasPendientesCierre([]);
        return;
      }

      const params = new URLSearchParams({
        institucion_id: String(institucionId),
      });

      if (cierreCajaFiltros.fecha_inicio) {
        params.set("fecha_inicio", cierreCajaFiltros.fecha_inicio);
      }

      if (cierreCajaFiltros.fecha_fin) {
        params.set("fecha_fin", cierreCajaFiltros.fecha_fin);
      }

      if (cierreCajaFiltros.punto_id) {
        params.set("punto_id", cierreCajaFiltros.punto_id);
      }

      const headers = {
        Authorization: `Bearer ${token}`,
      };

      const [respuestaCierres, respuestaPendientes] = await Promise.all([
        fetch(`${API_URL}/api/cierres?${params.toString()}`, { headers }),
        fetch(
          `${API_URL}/api/cierres/pendientes?institucion_id=${institucionId}`,
          { headers }
        ),
      ]);

      const dataCierres = await respuestaCierres.json();
      const dataPendientes = await respuestaPendientes.json();

      if (!respuestaCierres.ok) {
        throw new Error(
          dataCierres.message ||
          dataCierres.error ||
          "No se pudieron cargar los cierres"
        );
      }

      if (!respuestaPendientes.ok) {
        throw new Error(
          dataPendientes.message ||
          dataPendientes.error ||
          "No se pudieron cargar las cajas pendientes"
        );
      }

      setCierresCaja(Array.isArray(dataCierres) ? dataCierres : []);
      setCajasPendientesCierre(
        Array.isArray(dataPendientes) ? dataPendientes : []
      );

      // Las cajas se determinan por movimientos reales, no por jornadas.
      setJornadasHistorial([]);
    } catch (error) {
      console.error("Error cargando cierres/cajas pendientes:", error);
      alert(error.message || "No se pudieron cargar los cierres.");
    } finally {
      setCargandoCierres(false);
    }
  };

  const abrirCajaPendienteDesdeListado = async (caja) => {
    if (!caja?.id) return;

    const fechaCaja = normalizarFechaISO(
      caja?.fecha_operativa_texto ||
      caja?.fecha_operativa
    ) || obtenerFechaEcuadorISO();

    setJornadaCierreSeleccionada(caja);
    setMostrarSeleccionCajaAdminCierre(false);

    setCierreForm({
      fecha: fechaCaja,
      negocio: "POS NUBE",
      tarjeta_manual: "0",
      transferencia_manual: "0",
      observacion: "",
      denominaciones: {
        billete_1: "", billete_2: "", billete_5: "", billete_10: "",
        billete_20: "", billete_50: "", billete_100: "",
        moneda_001: "", moneda_005: "", moneda_010: "",
        moneda_025: "", moneda_050: "", moneda_1: "",
      },
    });

    setMostrarCrearCierre(true);
    await cargarResumenCierre(fechaCaja, caja);
  };

  const totalEfectivoContado = useMemo(() => {
    const d = cierreForm.denominaciones || {};
    return (
      Number(d.billete_1 || 0) * 1 + Number(d.billete_2 || 0) * 2 +
      Number(d.billete_5 || 0) * 5 + Number(d.billete_10 || 0) * 10 +
      Number(d.billete_20 || 0) * 20 + Number(d.billete_50 || 0) * 50 +
      Number(d.billete_100 || 0) * 100 + Number(d.moneda_001 || 0) * 0.01 +
      Number(d.moneda_005 || 0) * 0.05 + Number(d.moneda_010 || 0) * 0.10 +
      Number(d.moneda_025 || 0) * 0.25 + Number(d.moneda_050 || 0) * 0.50 +
      Number(d.moneda_1 || 0) * 1
    );
  }, [cierreForm.denominaciones]);

  const abrirDiagnosticoCierre = async (cierre) => {
    try {
      if (!cierre?.id) {
        alert("No se pudo identificar el cierre.");
        return;
      }

      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();

      if (!token || !institucionId) {
        alert("Sesión o institución no válida.");
        return;
      }

      const respuesta = await fetch(
        `${API_URL}/api/cierres/diagnostico/${Number(cierre.id)}?institucion_id=${Number(institucionId)}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          cache: "no-store",
        }
      );

      const data = await respuesta.json();

      if (!respuesta.ok) {
        throw new Error(
          data.message || data.error || "No se pudo generar el diagnóstico."
        );
      }

      const ventana = window.open("", "_blank");

      if (!ventana) {
        console.log("DIAGNÓSTICO DE CIERRE:", data);
        alert(
          "El navegador bloqueó la ventana. El diagnóstico quedó impreso en la consola."
        );
        return;
      }

      const jsonSeguro = JSON.stringify(data, null, 2)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

      ventana.document.write(`
        <!doctype html>
        <html>
          <head>
            <meta charset="utf-8" />
            <title>Diagnóstico cierre ${String(cierre.codigo_cierre || cierre.id)}</title>
            <style>
              body {
                margin: 0;
                padding: 24px;
                font-family: Arial, Helvetica, sans-serif;
                background: #f8fafc;
                color: #0f172a;
              }
              h1 { margin-top: 0; }
              .aviso {
                padding: 12px 14px;
                border: 1px solid #bfdbfe;
                border-radius: 10px;
                background: #eff6ff;
                margin-bottom: 16px;
                font-weight: 700;
              }
              pre {
                white-space: pre-wrap;
                overflow-wrap: anywhere;
                background: #fff;
                border: 1px solid #e2e8f0;
                border-radius: 12px;
                padding: 18px;
                font-size: 14px;
                line-height: 1.45;
              }
            </style>
          </head>
          <body>
            <h1>Diagnóstico de cierre</h1>
            <div class="aviso">
              SOLO LECTURA: esta pantalla no modifica ventas, cierres ni egresos.
            </div>
            <pre>${jsonSeguro}</pre>
          </body>
        </html>
      `);
      ventana.document.close();
    } catch (error) {
      console.error("Error diagnóstico cierre:", error);
      alert(error.message || "No se pudo abrir el diagnóstico.");
    }
  };

  // Cierre por movimientos reales, sin jornada.
  // Cierre por movimientos reales, sin jornada.
  const guardarCierre = async () => {
    try {
      setGuardandoCierre(true);
      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();
      const cajaParaCerrar =
        jornadaCierreSeleccionada ||
        (Array.isArray(cajasPendientesCierre)
          ? cajasPendientesCierre.find(
              (fila) =>
                Number(fila?.usuario_id || fila?.operador_id || 0) ===
                Number(usuario?.id || 0)
            )
          : null);

      if (!cierreForm.fecha) {
        alert("Selecciona la fecha del cierre.");
        return;
      }

      if (!cajaParaCerrar?.id) {
        alert("No existen movimientos nuevos para cerrar en esta caja.");
        return;
      }

      const enviarCierre = async (confirmarDescuadre = false) => {
        const respuesta = await fetch(`${API_URL}/api/cierres`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            institucion_id: Number(institucionId),
            operador_id: Number(
              cajaParaCerrar?.operador_id ||
              cajaParaCerrar?.usuario_id ||
              usuario?.id ||
              0
            ),
            punto_id: Number(cajaParaCerrar?.punto_id || 0) || null,
            punto_nombre: String(
              cajaParaCerrar?.punto_nombre ||
              localNuevaOrden ||
              "PRINCIPAL"
            ),
            fecha: cierreForm.fecha,
            negocio: "POS NUBE",
            efectivo_contado: totalEfectivoContado,
            tarjeta_manual: Number(cierreForm.tarjeta_manual || 0),
            transferencia_manual: Number(cierreForm.transferencia_manual || 0),
            observacion: cierreForm.observacion || "",
            denominaciones: cierreForm.denominaciones,
            confirmar_descuadre: confirmarDescuadre,
          }),
        });

        let data = {};
        try {
          data = await respuesta.json();
        } catch (_error) {
          data = {};
        }

        return { respuesta, data };
      };

      let { respuesta, data } = await enviarCierre(false);

      let mensajeNovedadCierre = "";

      if (
        !respuesta.ok &&
        data?.code === "REQUIERE_CONFIRMACION_DESCUADRE"
      ) {
        const lineas = [
          "ATENCIÓN: CIERRE CON DIFERENCIAS SIN GUARDAR",
          "",
          "Comprueba los comprobantes de transferencia, tarjeta y el punto de caja.",
          "Si la diferencia no es correcta, elige Cancelar y revisa el conteo.",
          "",
        ];

        if (data?.transferencia?.tiene_diferencia) {
          lineas.push(
            "TRANSFERENCIAS",
            `Registrado por el sistema: ${formatearMoneda(data.transferencia.esperado)}`,
            `Contado/comprobantes: ${formatearMoneda(data.transferencia.contado)}`,
            `Diferencia: ${formatearMoneda(data.transferencia.diferencia)}`,
            ""
          );
        }

        if (data?.tarjeta?.tiene_diferencia) {
          lineas.push(
            "TARJETA",
            `Registrado por el sistema: ${formatearMoneda(data.tarjeta.esperado)}`,
            `Contado: ${formatearMoneda(data.tarjeta.contado)}`,
            `Diferencia: ${formatearMoneda(data.tarjeta.diferencia)}`,
            ""
          );
        }

        // AJUSTE FIJO: la novedad NO se confirma antes de cerrar.
        // El backend registra la diferencia y el cierre continúa normalmente.
        // El detalle se muestra una sola vez DESPUÉS de guardar el cierre.
        const autorizarDescuadre = window.confirm(
          `${lineas.join("\n")}\n¿Confirmas que verificaste los valores y deseas guardar el cierre CON ESTAS DIFERENCIAS?`
        );
        if (!autorizarDescuadre) {
          // El servidor no guardó el cierre en el primer intento (HTTP 409).
          // Conservamos el formulario intacto para revisar el conteo.
          return;
        }
        mensajeNovedadCierre = lineas.join("\n");
        ({ respuesta, data } = await enviarCierre(true));




















      }

      if (!respuesta.ok) {
        throw new Error(
          data.error ||
          data.message ||
          "No se pudo guardar el cierre"
        );
      }

      setMostrarCrearCierre(false);
      setCierreDetalle(data.cierre || null);

      // IMPORTANTE: cada cierre comienza con un conteo físico independiente.
      // No conservar billetes, monedas, tarjeta ni transferencia del cierre anterior.
      setCierreForm({
        fecha: obtenerFechaEcuadorISO(),
        negocio: "POS NUBE",
        tarjeta_manual: "0",
        transferencia_manual: "0",
        observacion: "",
        denominaciones: {
          billete_1: "", billete_2: "", billete_5: "", billete_10: "",
          billete_20: "", billete_50: "", billete_100: "",
          moneda_001: "", moneda_005: "", moneda_010: "",
          moneda_025: "", moneda_050: "", moneda_1: "",
        },
      });

      setJornadaCierreSeleccionada(null);
      await cargarCierres();

      if (mensajeNovedadCierre) {
        alert(
          `${mensajeNovedadCierre}\nLa caja se cerró correctamente y la diferencia quedó registrada en la observación del cierre.`
        );
      } else {
        alert(
          "Cierre de caja guardado correctamente. Puedes continuar operando normalmente."
        );
      }

    } catch (error) {
      console.error("Error guardando cierre:", error);
      alert(error.message || "No se pudo guardar el cierre.");
    } finally {
      setGuardandoCierre(false);
    }
  };

  const reconciliarRecargasConsolidadoFrontend = (data) => {
    if (!data || typeof data !== "object") return data;

    const puntos = Array.isArray(data.puntos)
      ? data.puntos.map((cierre) => ({
          ...cierre,
          recargas_detalle: Array.isArray(cierre.recargas_detalle)
            ? [...cierre.recargas_detalle]
            : [],
        }))
      : [];

    const recargas = Array.isArray(data.recargas_detalle)
      ? data.recargas_detalle
      : [];

    if (!recargas.length || !puntos.length) {
      return data;
    }

    const normalizarIdentidad = (valor) =>
      String(valor || "")
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");

    const fechaCierre = (cierre) =>
      normalizarFechaISO(
        cierre?.fecha ||
          cierre?.periodo_hasta ||
          cierre?.created_at
      );

    const fechaRecarga = (recarga) =>
      normalizarFechaISO(
        recarga?.fecha_pago ||
          recarga?.fecha_transferencia ||
          recarga?.created_at
      );

    const puntoCompatible = (cierre, recarga) => {
      const cierrePuntoId = Number(cierre?.punto_id || 0);
      const recargaPuntoId = Number(recarga?.punto_id || 0);

      if (cierrePuntoId > 0 && recargaPuntoId > 0) {
        return cierrePuntoId === recargaPuntoId;
      }

      const cierrePunto = normalizarUbicacionFrontend(
        cierre?.punto_nombre || "",
        Number(data.institucion_id || 0)
      );

      const recargaPunto = recarga?.punto_nombre
        ? normalizarUbicacionFrontend(
            recarga.punto_nombre,
            Number(data.institucion_id || 0)
          )
        : "";

      return !recargaPunto || !cierrePunto || recargaPunto === cierrePunto;
    };

    const identidadCompatible = (cierre, recarga) => {
      const cierreId = Number(cierre?.usuario_id || 0);
      const recargaId = Number(recarga?.usuario_id || 0);

      if (cierreId > 0 && recargaId > 0 && cierreId === recargaId) {
        return true;
      }

      const identidadesCierre = [
        cierre?.usuario_correo,
        cierre?.usuario_nombre,
      ]
        .map(normalizarIdentidad)
        .filter(Boolean);

      const identidadesRecarga = [
        recarga?.usuario_correo,
        recarga?.usuario_nombre,
      ]
        .map(normalizarIdentidad)
        .filter(Boolean);

      return identidadesCierre.some((valor) =>
        identidadesRecarga.includes(valor)
      );
    };

    const idsYaAsignados = new Set();

    puntos.forEach((cierre) => {
      (cierre.recargas_detalle || []).forEach((recarga) => {
        const id = Number(recarga?.id || 0);
        if (id > 0) idsYaAsignados.add(id);
      });
    });

    const sinAsignar = [];

    recargas.forEach((recarga) => {
      const recargaId = Number(recarga?.id || 0);
      if (recargaId > 0 && idsYaAsignados.has(recargaId)) return;

      const candidatosIdentidad = puntos.filter(
        (cierre) =>
          fechaCierre(cierre) === fechaRecarga(recarga) &&
          puntoCompatible(cierre, recarga) &&
          identidadCompatible(cierre, recarga)
      );

      let destino = null;

      if (candidatosIdentidad.length === 1) {
        destino = candidatosIdentidad[0];
      } else if (candidatosIdentidad.length > 1) {
        // Si hay varios cierres del mismo operador en el día,
        // usamos el período exacto para no duplicar.
        const creado = recarga?.created_at
          ? new Date(recarga.created_at).getTime()
          : NaN;

        destino =
          candidatosIdentidad.find((cierre) => {
            const desde = cierre?.periodo_desde
              ? new Date(cierre.periodo_desde).getTime()
              : NaN;
            const hasta = cierre?.periodo_hasta
              ? new Date(cierre.periodo_hasta).getTime()
              : NaN;

            return (
              Number.isFinite(creado) &&
              Number.isFinite(desde) &&
              Number.isFinite(hasta) &&
              creado > desde &&
              creado <= hasta
            );
          }) || null;
      }

      if (!destino) {
        const candidatosFechaPunto = puntos.filter(
          (cierre) =>
            fechaCierre(cierre) === fechaRecarga(recarga) &&
            puntoCompatible(cierre, recarga)
        );

        // Solo asignamos por fecha/punto cuando hay UN único cierre posible.
        if (candidatosFechaPunto.length === 1) {
          destino = candidatosFechaPunto[0];
        }
      }

      if (destino) {
        destino.recargas_detalle.push(recarga);
        if (recargaId > 0) idsYaAsignados.add(recargaId);
      } else {
        sinAsignar.push(recarga);
      }
    });

    const recalcularRecargasCierre = (cierre) => {
      const detalle = Array.isArray(cierre.recargas_detalle)
        ? cierre.recargas_detalle
        : [];

      const efectivo = detalle
        .filter(
          (r) =>
            String(r?.metodo_pago || "").trim().toUpperCase() ===
            "EFECTIVO"
        )
        .reduce((total, r) => total + Number(r?.monto || 0), 0);

      const transferencia = detalle
        .filter(
          (r) =>
            String(r?.metodo_pago || "").trim().toUpperCase() ===
            "TRANSFERENCIA"
        )
        .reduce((total, r) => total + Number(r?.monto || 0), 0);

      const subtotalVentas =
        Number(cierre?.ventas_efectivo || 0) +
        Number(cierre?.ventas_transferencia || 0) +
        Number(cierre?.ventas_tarjeta || 0) +
        Number(cierre?.ventas_saldo || 0) +
        Number(cierre?.ventas_credito || 0);

      return {
        ...cierre,
        recargas_efectivo: efectivo,
        recargas_transferencia: transferencia,
        subtotal_recargas: efectivo + transferencia,
        subtotal_ventas: subtotalVentas,
        efectivo_esperado:
          Number(cierre?.ventas_efectivo || 0) +
          efectivo -
          Number(cierre?.egresos_total || 0),
        gran_total: subtotalVentas + efectivo + transferencia,
      };
    };

    let puntosFinales = puntos.map(recalcularRecargasCierre);

    /*
     * Si una recarga histórica no tiene datos suficientes para saber
     * qué operador cerró esa caja, NO la atribuimos a una persona equivocada.
     * Creamos un bloque separado para que el reporte siga cuadrando con el detalle.
     */
    const grupos = new Map();

    sinAsignar.forEach((recarga) => {
      const fecha = fechaRecarga(recarga) || data.fecha || "";
      const usuarioClave =
        Number(recarga?.usuario_id || 0) > 0
          ? `ID:${Number(recarga.usuario_id)}`
          : normalizarIdentidad(recarga?.usuario_correo)
          ? `MAIL:${normalizarIdentidad(recarga.usuario_correo)}`
          : normalizarIdentidad(recarga?.usuario_nombre)
          ? `NOMBRE:${normalizarIdentidad(recarga.usuario_nombre)}`
          : "SIN_OPERADOR";

      const puntoClave =
        Number(recarga?.punto_id || 0) > 0
          ? `P:${Number(recarga.punto_id)}`
          : `PN:${normalizarIdentidad(recarga?.punto_nombre || "SIN_PUNTO")}`;

      const clave = `${fecha}|${usuarioClave}|${puntoClave}`;

      if (!grupos.has(clave)) grupos.set(clave, []);
      grupos.get(clave).push(recarga);
    });

    grupos.forEach((grupo) => {
      const primera = grupo[0];
      const sintetico = recalcularRecargasCierre({
        id: `RECARGAS-${primera?.id || Date.now()}`,
        institucion_id: data.institucion_id,
        fecha: fechaRecarga(primera) || data.fecha,
        usuario_id: primera?.usuario_id || null,
        usuario_nombre:
          primera?.usuario_nombre ||
          primera?.usuario_correo ||
          "RECARGAS DEL DÍA",
        usuario_correo: primera?.usuario_correo || "",
        punto_id: primera?.punto_id || null,
        punto_nombre:
          primera?.punto_nombre ||
          (Number(data.institucion_id) === 1 ? "BAR" : "RECARGAS"),
        tipo_cierre: "RECARGAS_SIN_CIERRE_HISTORICO",
        codigo_cierre: `REC-${String(
          fechaRecarga(primera) || data.fecha || ""
        ).replace(/-/g, "")}-${primera?.id || 0}`,
        ventas_efectivo: 0,
        ventas_transferencia: 0,
        ventas_tarjeta: 0,
        ventas_saldo: 0,
        ventas_credito: 0,
        egresos_total: 0,
        efectivo_contado: 0,
        tarjeta_manual: 0,
        transferencia_manual: 0,
        diferencia_efectivo: 0,
        diferencia_tarjeta: 0,
        diferencia_transferencia: 0,
        diferencia_general: 0,
        recargas_detalle: grupo,
        egresos_detalle: [],
      });

      puntosFinales.push(sintetico);
    });

    const sumar = (campo) =>
      puntosFinales.reduce(
        (total, cierre) => total + Number(cierre?.[campo] || 0),
        0
      );

    return {
      ...data,
      puntos: puntosFinales,
      // Conservamos la cantidad de cierres reales; los bloques REC-* son informativos.
      cantidad_cierres:
        Number(data.cantidad_cierres || 0) ||
        puntos.filter(
          (cierre) =>
            String(cierre?.tipo_cierre || "") !==
            "RECARGAS_SIN_CIERRE_HISTORICO"
        ).length,
      recargas_efectivo: sumar("recargas_efectivo"),
      recargas_transferencia: sumar("recargas_transferencia"),
      subtotal_recargas: sumar("subtotal_recargas"),
      subtotal_ventas: sumar("subtotal_ventas"),
      gran_total: sumar("gran_total"),
    };
  };

const verCierreConsolidado = async () => {
    try {
      setCargandoConsolidado(true);
      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();
      const fechaInicio =
        cierreCajaFiltros.fecha_inicio ||
        cierreCajaFiltros.fecha_fin ||
        obtenerFechaEcuadorISO();
      const fechaFin =
        cierreCajaFiltros.fecha_fin ||
        cierreCajaFiltros.fecha_inicio ||
        obtenerFechaEcuadorISO();

      if (fechaFin < fechaInicio) {
        throw new Error("La fecha final no puede ser menor que la fecha inicial.");
      }

      const params = new URLSearchParams({
        institucion_id: String(institucionId),
        fecha_inicio: fechaInicio,
        fecha_fin: fechaFin,
      });

      const respuesta = await fetch(
        `${API_URL}/api/cierres/consolidado?${params.toString()}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await respuesta.json();

      if (!respuesta.ok) {
        throw new Error(
          data.message || data.error || "No se pudo calcular el cierre total"
        );
      }

      // El backend ya devuelve el consolidado resuelto con cierres reales.
      // No redistribuir recargas en frontend para evitar cierres REC-* artificiales.
      setCierreConsolidado(data);
    } catch (error) {
      console.error("Error cargando cierre total:", error);
      alert(error.message || "No se pudo calcular el cierre total.");
    } finally {
      setCargandoConsolidado(false);
    }
  };

  const obtenerNombreInstitucionConsolidado = () =>
    institucionActiva?.nombre ||
    INSTITUCIONES.find(
      (item) =>
        Number(item.id) === Number(obtenerInstitucionActivaId())
    )?.nombre ||
    "Institución";

  const redondearValorCierre = (valor) =>
    Math.round((Number(valor || 0) + Number.EPSILON) * 100) / 100;

  const calcularDetalleFinancieroCierre = (cierre) => {
    const ventasEfectivo = redondearValorCierre(cierre?.ventas_efectivo);
    const ventasTransferencia = redondearValorCierre(cierre?.ventas_transferencia);
    const ventasTarjeta = redondearValorCierre(cierre?.ventas_tarjeta);
    const ventasSaldo = redondearValorCierre(cierre?.ventas_saldo);
    const ventasCredito = redondearValorCierre(cierre?.ventas_credito);
    const subtotalVentas = redondearValorCierre(
      ventasEfectivo + ventasTransferencia + ventasTarjeta + ventasSaldo + ventasCredito
    );

    const recargasDetalleCierre = Array.isArray(cierre?.recargas_detalle)
      ? cierre.recargas_detalle
      : [];

    const recargasEfectivo = redondearValorCierre(
      recargasDetalleCierre.length
        ? recargasDetalleCierre
            .filter(
              (r) =>
                String(r?.metodo_pago || "").trim().toUpperCase() ===
                "EFECTIVO"
            )
            .reduce((total, r) => total + Number(r?.monto || 0), 0)
        : cierre?.recargas_efectivo
    );

    const recargasTransferencia = redondearValorCierre(
      recargasDetalleCierre.length
        ? recargasDetalleCierre
            .filter(
              (r) =>
                String(r?.metodo_pago || "").trim().toUpperCase() ===
                "TRANSFERENCIA"
            )
            .reduce((total, r) => total + Number(r?.monto || 0), 0)
        : cierre?.recargas_transferencia
    );

    const subtotalRecargas = redondearValorCierre(
      recargasEfectivo + recargasTransferencia
    );

    // Fuente de verdad del reporte:
    // cuando existe detalle real de egresos, TOTAL EGRESOS debe ser exactamente
    // la suma de las filas que el usuario ve en pantalla/PDF/Excel.
    // Solo cierres históricos sin detalle usan el total guardado.
    const egresosDetalleCierre = Array.isArray(cierre?.egresos_detalle)
      ? cierre.egresos_detalle
      : [];

    const egresos = redondearValorCierre(
      egresosDetalleCierre.length
        ? egresosDetalleCierre.reduce(
            (total, egreso) => total + Number(egreso?.total || 0),
            0
          )
        : cierre?.egresos_total ?? cierre?.subtotal_egresos
    );

    const efectivoEsperado = redondearValorCierre(
      ventasEfectivo + recargasEfectivo - egresos
    );
    const efectivoContado = redondearValorCierre(cierre?.efectivo_contado);
    const diferenciaEfectivo = redondearValorCierre(
      efectivoContado - efectivoEsperado
    );

    const transferenciaEsperada = redondearValorCierre(
      ventasTransferencia + recargasTransferencia
    );
    const transferenciaContada = redondearValorCierre(
      cierre?.transferencia_manual
    );
    const diferenciaTransferencia = redondearValorCierre(
      transferenciaContada - transferenciaEsperada
    );

    const diferenciaGeneral = redondearValorCierre(
      diferenciaEfectivo + diferenciaTransferencia
    );
    const granTotal = redondearValorCierre(subtotalVentas + subtotalRecargas);

    return {
      ventasEfectivo,
      ventasTransferencia,
      ventasTarjeta,
      ventasSaldo,
      ventasCredito,
      subtotalVentas,
      recargasEfectivo,
      recargasTransferencia,
      subtotalRecargas,
      egresos,
      efectivoEsperado,
      efectivoContado,
      diferenciaEfectivo,
      transferenciaEsperada,
      transferenciaContada,
      diferenciaTransferencia,
      diferenciaGeneral,
      granTotal,
    };
  };

  const obtenerResumenRecargasLocalConsolidado = () => {
    const detalle = Array.isArray(cierreConsolidado?.recargas_detalle)
      ? cierreConsolidado.recargas_detalle
      : [];

    const efectivo = redondearValorCierre(
      detalle
        .filter(
          (r) =>
            String(r?.metodo_pago || "").trim().toUpperCase() ===
            "EFECTIVO"
        )
        .reduce((total, r) => total + Number(r?.monto || 0), 0)
    );

    const transferencia = redondearValorCierre(
      detalle
        .filter(
          (r) =>
            String(r?.metodo_pago || "").trim().toUpperCase() ===
            "TRANSFERENCIA"
        )
        .reduce((total, r) => total + Number(r?.monto || 0), 0)
    );

    return {
      efectivo,
      transferencia,
      subtotal: redondearValorCierre(efectivo + transferencia),
    };
  };

  const obtenerResumenCierreConsolidadoDetallado = () => {
    const cierres = Array.isArray(cierreConsolidado?.puntos)
      ? cierreConsolidado.puntos
      : [];
    const detalles = cierres.map(calcularDetalleFinancieroCierre);
    const sumar = (campo) =>
      redondearValorCierre(
        detalles.reduce(
          (total, detalle) => total + Number(detalle?.[campo] || 0),
          0
        )
      );

    const recargasLocal = obtenerResumenRecargasLocalConsolidado();
    const subtotalVentas = sumar("subtotalVentas");

    return {
      cantidadCierres: Number(cierreConsolidado?.cantidad_cierres || cierres.length),
      ventasEfectivo: sumar("ventasEfectivo"),
      ventasTransferencia: sumar("ventasTransferencia"),
      ventasTarjeta: sumar("ventasTarjeta"),
      ventasSaldo: sumar("ventasSaldo"),
      ventasCredito: sumar("ventasCredito"),
      subtotalVentas,
      recargasEfectivo: recargasLocal.efectivo,
      recargasTransferencia: recargasLocal.transferencia,
      subtotalRecargas: recargasLocal.subtotal,
      egresos: sumar("egresos"),
      efectivoEsperado: sumar("efectivoEsperado"),
      efectivoContado: sumar("efectivoContado"),
      diferenciaEfectivo: sumar("diferenciaEfectivo"),
      transferenciaEsperada: sumar("transferenciaEsperada"),
      transferenciaContada: sumar("transferenciaContada"),
      diferenciaTransferencia: sumar("diferenciaTransferencia"),
      diferenciaGeneral: sumar("diferenciaGeneral"),
      granTotal: redondearValorCierre(
        subtotalVentas + recargasLocal.subtotal
      ),
    };
  };

  const obtenerRangoTextoCierreConsolidado = () => {
    if (!cierreConsolidado) return "-";
    const inicio =
      normalizarFechaISO(cierreConsolidado.fecha_inicio) ||
      normalizarFechaISO(cierreConsolidado.fecha);
    const fin =
      normalizarFechaISO(cierreConsolidado.fecha_fin) ||
      normalizarFechaISO(cierreConsolidado.fecha);
    if (!inicio && !fin) return "-";
    if (inicio === fin) return formatearSoloFecha(inicio);
    return `${formatearSoloFecha(inicio)} al ${formatearSoloFecha(fin)}`;
  };

  const obtenerEgresosDetalladosConsolidado = () => {
    const cierres = Array.isArray(cierreConsolidado?.puntos)
      ? cierreConsolidado.puntos
      : [];
    const filas = [];

    cierres.forEach((cierre) => {
      const nombreCierre = String(cierre.usuario_nombre || "").trim();
      const operador =
        nombreCierre && !nombreCierre.includes("@")
          ? nombreCierre
          : "Operador";
      const ubicacion = cierre.punto_nombre || "-";
      const detalle = Array.isArray(cierre.egresos_detalle)
        ? cierre.egresos_detalle
        : [];

      if (detalle.length) {
        detalle.forEach((egreso) => {
          filas.push({
            fecha: egreso.fecha || normalizarFechaISO(cierre.fecha) || "-",
            operador: (() => {
              const nombreEgreso = String(egreso.usuario_nombre || "").trim();
              if (nombreEgreso && !nombreEgreso.includes("@")) return nombreEgreso;
              return operador;
            })(),
            ubicacion: egreso.punto_nombre || ubicacion,
            concepto: egreso.nombre_egreso || egreso.tipo_egreso || "Egreso",
            descripcion: egreso.descripcion || "-",
            factura: egreso.numero_factura || "-",
            total: redondearValorCierre(egreso.total),
          });
        });
        return;
      }

      const totalCierre = redondearValorCierre(cierre.egresos_total);
      if (totalCierre > 0) {
        filas.push({
          fecha: normalizarFechaISO(cierre.fecha) || "-",
          operador,
          ubicacion,
          concepto: "Egreso histórico",
          descripcion: "El cierre conserva el total, pero no existe detalle vinculado para este registro histórico.",
          factura: "-",
          total: totalCierre,
        });
      }
    });

    return filas;
  };

  const obtenerRecargasDetalladasConsolidado = () => {
    /*
     * Fuente principal para el reporte:
     * todas las recargas reales de la institución dentro del período consultado.
     * No depende de que una recarga histórica esté vinculada a un cierre.
     */
    const detalleRango = Array.isArray(cierreConsolidado?.recargas_detalle)
      ? cierreConsolidado.recargas_detalle
      : [];

    if (detalleRango.length) {
      return detalleRango.map((recarga) => ({
        fecha:
          recarga.fecha_pago ||
          normalizarFechaISO(recarga.created_at) ||
          "-",
        alumno:
          String(recarga.alumno_nombre || "").trim() || "Alumno",
        valor: redondearValorCierre(recarga.monto),
        forma_pago:
          String(recarga.metodo_pago || "-").trim().toUpperCase(),
      }));
    }

    // Compatibilidad con reportes generados por una versión anterior del backend.
    const cierres = Array.isArray(cierreConsolidado?.puntos)
      ? cierreConsolidado.puntos
      : [];
    const filas = [];

    cierres.forEach((cierre) => {
      const detalle = Array.isArray(cierre.recargas_detalle)
        ? cierre.recargas_detalle
        : [];

      detalle.forEach((recarga) => {
        filas.push({
          fecha:
            recarga.fecha_pago ||
            normalizarFechaISO(cierre.fecha) ||
            "-",
          alumno:
            String(recarga.alumno_nombre || "").trim() || "Alumno",
          valor: redondearValorCierre(recarga.monto),
          forma_pago:
            String(recarga.metodo_pago || "-").trim().toUpperCase(),
        });
      });
    });

    return filas;
  };

  const descargarCierreConsolidadoExcel = () => {
    if (!cierreConsolidado) return;

    const institucion = obtenerNombreInstitucionConsolidado();
    const rango = obtenerRangoTextoCierreConsolidado();
    const resumen = obtenerResumenCierreConsolidadoDetallado();
    const cierres = Array.isArray(cierreConsolidado.puntos)
      ? cierreConsolidado.puntos
      : [];
    const egresos = obtenerEgresosDetalladosConsolidado();
    const recargas = obtenerRecargasDetalladasConsolidado();
    const filas = [];
    const merges = [];

    filas.push(["REPORTE CONSOLIDADO DE CIERRES DE CAJA", "", "", ""]);
    merges.push({ s: { r: 0, c: 0 }, e: { r: 0, c: 3 } });
    filas.push(["Institución", institucion, "Período", rango]);
    filas.push(["Cierres incluidos", resumen.cantidadCierres, "Código", cierreConsolidado.codigo_consolidado || "-"]);
    filas.push([]);

    cierres.forEach((cierre, indice) => {
      const d = calcularDetalleFinancieroCierre(cierre);
      const fecha = formatearSoloFecha(cierre.fecha);
      const operador = cierre.usuario_nombre || cierre.usuario_correo || "-";
      const ubicacion = cierre.punto_nombre || "-";

      const filaTitulo = filas.length;
      filas.push([`${fecha} · ${ubicacion} · ${operador}`, "", "", ""]);
      merges.push({ s: { r: filaTitulo, c: 0 }, e: { r: filaTitulo, c: 3 } });

      const izquierda = [
        ["Recargas efectivo", d.recargasEfectivo],
        ["Recargas transferencia", d.recargasTransferencia],
        ["SUBTOTAL RECARGAS", d.subtotalRecargas],
        ["Ventas efectivo", d.ventasEfectivo],
        ["Ventas transferencia", d.ventasTransferencia],
        ["Ventas saldo", d.ventasSaldo],
        ["Ventas crédito", d.ventasCredito],
        ["SUBTOTAL VENTAS", d.subtotalVentas],
      ];

      const derecha = [
        ["Total egresos", d.egresos],
        ["Efectivo esperado", d.efectivoEsperado],
        ["Efectivo contado", d.efectivoContado],
        ["DIFERENCIA EFECTIVO", d.diferenciaEfectivo],
        ["Transferencia esperada", d.transferenciaEsperada],
        ["Transferencia comprobada", d.transferenciaContada],
        ["DIF. TRANSFERENCIA", d.diferenciaTransferencia],
      ];

      const maximo = Math.max(izquierda.length, derecha.length);
      for (let i = 0; i < maximo; i += 1) {
        filas.push([
          izquierda[i]?.[0] || "",
          izquierda[i]?.[1] ?? "",
          derecha[i]?.[0] || "",
          derecha[i]?.[1] ?? "",
        ]);
      }

      filas.push(["DIFERENCIA GENERAL", d.diferenciaGeneral, "GRAN TOTAL", d.granTotal]);
      if (indice < cierres.length - 1) filas.push([]);
    });

    filas.push([]);
    const filaGranTotal = filas.length;
    filas.push(["GRAN TOTAL DEL LOCAL", resumen.granTotal, "DIFERENCIA GENERAL", resumen.diferenciaGeneral]);

    filas.push([]);
    const filaEgresosTitulo = filas.length;
    filas.push(["DETALLE DE EGRESOS REGISTRADOS POR OPERARIO", "", "", ""]);
    merges.push({ s: { r: filaEgresosTitulo, c: 0 }, e: { r: filaEgresosTitulo, c: 3 } });
    filas.push(["Fecha / Operador", "Ubicación", "Concepto / Descripción / Factura", "Valor"]);

    if (!egresos.length) {
      filas.push(["Sin egresos registrados en el período", "", "", 0]);
    } else {
      egresos.forEach((e) => {
        filas.push([
          `${formatearSoloFecha(e.fecha)} · ${e.operador}`,
          e.ubicacion,
          `${e.concepto}${e.descripcion && e.descripcion !== "-" ? ` · ${e.descripcion}` : ""}${e.factura && e.factura !== "-" ? ` · Factura: ${e.factura}` : ""}`,
          e.total,
        ]);
      });
    }

    filas.push(["TOTAL EGRESOS", resumen.egresos, "", ""]);

    filas.push([]);
    const filaRecargasTitulo = filas.length;
    filas.push(["DETALLE DE RECARGAS REGISTRADAS", "", "", ""]);
    merges.push({ s: { r: filaRecargasTitulo, c: 0 }, e: { r: filaRecargasTitulo, c: 3 } });
    filas.push(["Fecha de pago", "Alumno", "Forma de pago", "Valor"]);

    if (!recargas.length) {
      filas.push(["Sin recargas registradas en el período", "", "", 0]);
    } else {
      recargas.forEach((r) => {
        filas.push([
          formatearSoloFecha(r.fecha),
          r.alumno,
          r.forma_pago,
          r.valor,
        ]);
      });
    }

    filas.push([
      "TOTAL RECARGAS",
      resumen.subtotalRecargas,
      "",
      "",
    ]);

    const hoja = XLSX.utils.aoa_to_sheet(filas);
    hoja["!merges"] = merges;
    hoja["!cols"] = [
      { wch: 30 },
      { wch: 18 },
      { wch: 38 },
      { wch: 18 },
    ];

    const moneda = '"$"#,##0.00;[Red]-"$"#,##0.00';
    Object.keys(hoja).forEach((celda) => {
      if (celda.startsWith("!")) return;
      const ref = XLSX.utils.decode_cell(celda);
      const valor = hoja[celda]?.v;
      if (typeof valor === "number" && [1, 3].includes(ref.c)) {
        hoja[celda].z = moneda;
      }
    });

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, hoja, "Resumen cierres");

    const inicio = normalizarFechaISO(cierreConsolidado.fecha_inicio || cierreConsolidado.fecha);
    const fin = normalizarFechaISO(cierreConsolidado.fecha_fin || cierreConsolidado.fecha);
    const sufijo = inicio === fin ? fin : `${inicio}_${fin}`;

    XLSX.writeFile(
      workbook,
      `reporte_cierres_${String(institucion).replace(/[^a-z0-9]+/gi, "_")}_${sufijo}.xlsx`
    );
  };

  const descargarCierreConsolidadoPdf = () => {
    if (!cierreConsolidado) return;

    const institucion = obtenerNombreInstitucionConsolidado();
    const rango = obtenerRangoTextoCierreConsolidado();
    const resumen = obtenerResumenCierreConsolidadoDetallado();
    const cierres = Array.isArray(cierreConsolidado.puntos)
      ? cierreConsolidado.puntos
      : [];
    const egresos = obtenerEgresosDetalladosConsolidado();
    const recargas = obtenerRecargasDetalladasConsolidado();

    /*
     * PDF A4 REAL
     * ------------------------------------------------------------
     * Antes se creaba una sola página con altura dinámica. Al imprimir,
     * el visor reducía todo el contenido para hacerlo caber y quedaba
     * demasiado pequeño. Ahora usamos A4 estándar y agregamos páginas
     * automáticamente cuando hace falta, conservando el mismo reporte.
     */
    const doc = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
    });

    const margenIzq = 12;
    const margenDer = 12;
    const limiteInferior = 282;
    const xIzq = 12;
    const xDer = 106;
    const ancho = 92;
    const altoFila = 7;

    const dibujarEncabezado = (mostrarResumen = false) => {
      doc.setFont(undefined, "bold");
      doc.setFontSize(15);
      doc.text("REPORTE CONSOLIDADO DE CIERRES DE CAJA", margenIzq, 13);

      doc.setFont(undefined, "normal");
      doc.setFontSize(9.5);
      doc.text(`Institución: ${institucion}`, margenIzq, 20);
      doc.text(`Período: ${rango}`, margenIzq, 26);

      if (mostrarResumen) {
        doc.text(
          `Cierres incluidos: ${resumen.cantidadCierres}`,
          margenIzq,
          32
        );
        return 39;
      }

      return 33;
    };

    let y = dibujarEncabezado(true);

    const nuevaPagina = (tituloSeccion = "") => {
      doc.addPage("a4", "portrait");
      y = dibujarEncabezado(false);

      if (tituloSeccion) {
        doc.setFont(undefined, "bold");
        doc.setFontSize(10.5);
        doc.text(tituloSeccion, margenIzq, y);
        y += 6;
      }
    };

    const asegurarEspacio = (altoNecesario, tituloSeccion = "") => {
      if (y + altoNecesario <= limiteInferior) return;
      nuevaPagina(tituloSeccion);
    };

    const caja = (x, yFila, etiqueta, valor, fuerte = false) => {
      doc.rect(x, yFila, ancho, altoFila);
      doc.line(x + 62, yFila, x + 62, yFila + altoFila);

      doc.setFont(undefined, fuerte ? "bold" : "normal");
      doc.setFontSize(8.2);

      doc.text(String(etiqueta || ""), x + 2, yFila + 4.8, {
        maxWidth: 58,
      });

      doc.text(String(valor || ""), x + ancho - 2, yFila + 4.8, {
        align: "right",
        maxWidth: 27,
      });
    };

    cierres.forEach((cierre) => {
      const d = calcularDetalleFinancieroCierre(cierre);
      const operador = cierre.usuario_nombre || cierre.usuario_correo || "-";
      const ubicacion = cierre.punto_nombre || "-";
      const fecha = formatearSoloFecha(cierre.fecha);

      const izquierda = [
        ["RECARGAS EFECTIVO", formatearMoneda(d.recargasEfectivo)],
        ["RECARGAS TRANSFERENCIA", formatearMoneda(d.recargasTransferencia)],
        ["SUBTOTAL RECARGAS", formatearMoneda(d.subtotalRecargas), true],
        ["VENTAS EFECTIVO", formatearMoneda(d.ventasEfectivo)],
        ["VENTAS TRANSFERENCIA", formatearMoneda(d.ventasTransferencia)],
        ["VENTAS SALDO", formatearMoneda(d.ventasSaldo)],
        ["VENTAS CRÉDITO", formatearMoneda(d.ventasCredito)],
        ["SUBTOTAL VENTAS", formatearMoneda(d.subtotalVentas), true],
      ];

      const derecha = [
        ["TOTAL EGRESOS", formatearMoneda(d.egresos), true],
        ["EFECTIVO ESPERADO", formatearMoneda(d.efectivoEsperado)],
        ["EFECTIVO CONTADO", formatearMoneda(d.efectivoContado)],
        ["DIFERENCIA EFECTIVO", formatearMoneda(d.diferenciaEfectivo), true],
        ["TRANSF. ESPERADA", formatearMoneda(d.transferenciaEsperada)],
        ["TRANSF. COMPROBADA", formatearMoneda(d.transferenciaContada)],
        ["DIF. TRANSFERENCIA", formatearMoneda(d.diferenciaTransferencia), true],
      ];

      const altoBloque =
        5 +
        Math.max(izquierda.length, derecha.length) * altoFila +
        2 +
        altoFila +
        9;

      asegurarEspacio(altoBloque);

      doc.setFont(undefined, "bold");
      doc.setFontSize(10);
      doc.text(`${fecha} · ${ubicacion} · ${operador}`, margenIzq, y);

      doc.setFont(undefined, "normal");
      doc.setFontSize(8);
      doc.text(obtenerCodigoCierre(cierre), 198, y, { align: "right" });

      y += 5;

      const yCaja = y;

      izquierda.forEach((fila, i) =>
        caja(
          xIzq,
          yCaja + i * altoFila,
          fila[0],
          fila[1],
          Boolean(fila[2])
        )
      );

      derecha.forEach((fila, i) =>
        caja(
          xDer,
          yCaja + i * altoFila,
          fila[0],
          fila[1],
          Boolean(fila[2])
        )
      );

      const yResultado =
        yCaja +
        Math.max(izquierda.length, derecha.length) * altoFila +
        2;

      caja(
        xIzq,
        yResultado,
        "DIFERENCIA GENERAL",
        formatearMoneda(d.diferenciaGeneral),
        true
      );

      caja(
        xDer,
        yResultado,
        "GRAN TOTAL",
        formatearMoneda(d.granTotal),
        true
      );

      y = yResultado + altoFila + 9;
    });

    asegurarEspacio(15);

    doc.setFont(undefined, "bold");
    doc.setLineWidth(0.6);
    doc.rect(12, y, 186, 10);
    doc.setFontSize(12);
    doc.text("GRAN TOTAL DEL LOCAL", 15, y + 6.7);
    doc.text(formatearMoneda(resumen.granTotal), 195, y + 6.7, {
      align: "right",
    });
    y += 17;

    asegurarEspacio(18, "DETALLE DE EGRESOS REGISTRADOS POR OPERARIO");

    doc.setFont(undefined, "bold");
    doc.setFontSize(10.5);
    doc.text("DETALLE DE EGRESOS REGISTRADOS POR OPERARIO", 12, y);
    y += 6;

    doc.setFont(undefined, "normal");
    doc.setFontSize(8.2);

    if (!egresos.length) {
      asegurarEspacio(10, "DETALLE DE EGRESOS REGISTRADOS POR OPERARIO");
      doc.rect(12, y, 186, 9);
      doc.text("Sin egresos registrados en el período.", 14, y + 5.7);
      y += 11;
    } else {
      egresos.forEach((e) => {
        const textoEgreso =
          `${formatearSoloFecha(e.fecha)} · ${e.operador} · ${e.ubicacion} · ${e.concepto}` +
          `${
            e.descripcion && e.descripcion !== "-"
              ? ` · ${e.descripcion}`
              : ""
          }` +
          `${
            e.factura && e.factura !== "-"
              ? ` · Factura: ${e.factura}`
              : ""
          }`;

        const lineas = doc.splitTextToSize(textoEgreso, 153);
        const alto = Math.max(10, lineas.length * 4.2 + 4);

        asegurarEspacio(
          alto + 2,
          "DETALLE DE EGRESOS REGISTRADOS POR OPERARIO"
        );

        doc.rect(12, y, 186, alto);
        doc.text(lineas, 14, y + 5);

        doc.setFont(undefined, "bold");
        doc.text(formatearMoneda(e.total), 195, y + 5, {
          align: "right",
        });

        doc.setFont(undefined, "normal");
        y += alto;
      });
    }

    asegurarEspacio(10, "DETALLE DE EGRESOS REGISTRADOS POR OPERARIO");

    doc.setFont(undefined, "bold");
    doc.rect(12, y, 186, 9);
    doc.text("TOTAL EGRESOS", 14, y + 5.8);
    doc.text(formatearMoneda(resumen.egresos), 195, y + 5.8, {
      align: "right",
    });
    y += 16;

    asegurarEspacio(18, "DETALLE DE RECARGAS REGISTRADAS");

    doc.setFont(undefined, "bold");
    doc.setFontSize(10.5);
    doc.text("DETALLE DE RECARGAS REGISTRADAS", 12, y);
    y += 6;

    const dibujarCabeceraRecargas = () => {
      doc.setFont(undefined, "bold");
      doc.setFontSize(8.2);
      doc.rect(12, y, 186, 9);
      doc.line(43, y, 43, y + 9);
      doc.line(132, y, 132, y + 9);
      doc.line(166, y, 166, y + 9);
      doc.text("FECHA", 14, y + 5.8);
      doc.text("ALUMNO", 45, y + 5.8);
      doc.text("FORMA DE PAGO", 134, y + 5.8);
      doc.text("VALOR", 195, y + 5.8, { align: "right" });
      y += 9;
      doc.setFont(undefined, "normal");
    };

    dibujarCabeceraRecargas();

    if (!recargas.length) {
      asegurarEspacio(10, "DETALLE DE RECARGAS REGISTRADAS");
      doc.rect(12, y, 186, 9);
      doc.text("Sin recargas registradas en el período.", 14, y + 5.8);
      y += 11;
    } else {
      recargas.forEach((r) => {
        if (y + 10 > limiteInferior) {
          nuevaPagina("DETALLE DE RECARGAS REGISTRADAS");
          dibujarCabeceraRecargas();
        }

        const nombreAlumno = String(r.alumno || "Alumno");
        const lineasAlumno = doc.splitTextToSize(nombreAlumno, 84);
        const alto = Math.max(9, lineasAlumno.length * 4.2 + 3);

        if (y + alto > limiteInferior) {
          nuevaPagina("DETALLE DE RECARGAS REGISTRADAS");
          dibujarCabeceraRecargas();
        }

        doc.rect(12, y, 186, alto);
        doc.line(43, y, 43, y + alto);
        doc.line(132, y, 132, y + alto);
        doc.line(166, y, 166, y + alto);

        doc.setFont(undefined, "normal");
        doc.setFontSize(8.2);
        doc.text(formatearSoloFecha(r.fecha), 14, y + 5.5);
        doc.text(lineasAlumno, 45, y + 5.5);
        doc.text(String(r.forma_pago || "-"), 134, y + 5.5, {
          maxWidth: 30,
        });

        doc.setFont(undefined, "bold");
        doc.text(formatearMoneda(r.valor), 195, y + 5.5, {
          align: "right",
        });

        y += alto;
      });
    }

    asegurarEspacio(10, "DETALLE DE RECARGAS REGISTRADAS");

    doc.setFont(undefined, "bold");
    doc.rect(12, y, 186, 9);
    doc.text("TOTAL RECARGAS", 14, y + 5.8);
    doc.text(formatearMoneda(resumen.subtotalRecargas), 195, y + 5.8, {
      align: "right",
    });

    // Pie de página en todas las hojas A4.
    const paginas = doc.getNumberOfPages();
    for (let pagina = 1; pagina <= paginas; pagina += 1) {
      doc.setPage(pagina);
      doc.setFont(undefined, "normal");
      doc.setFontSize(7.5);
      doc.text(
        `POS NUBE · ${institucion} · ${rango} · Página ${pagina} de ${paginas}`,
        12,
        291
      );
    }

    const inicio = normalizarFechaISO(
      cierreConsolidado.fecha_inicio || cierreConsolidado.fecha
    );
    const fin = normalizarFechaISO(
      cierreConsolidado.fecha_fin || cierreConsolidado.fecha
    );
    const sufijo = inicio === fin ? fin : `${inicio}_${fin}`;

    doc.save(
      `reporte_cierres_${String(institucion).replace(
        /[^a-z0-9]+/gi,
        "_"
      )}_${sufijo}.pdf`
    );
  };

  const descargarCierreConsolidado = () => {
    if (!cierreConsolidado) return;

    if (formatoDescargaConsolidado === "PDF") {
      descargarCierreConsolidadoPdf();
      return;
    }

    descargarCierreConsolidadoExcel();
  };


  const verCierre = async (cierre) => {
    try {
      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();
      const respuesta = await fetch(
        `${API_URL}/api/cierres/${cierre.id}?institucion_id=${institucionId}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const data = await respuesta.json();
      if (!respuesta.ok) throw new Error(data.message || data.error || "No se pudo abrir el cierre");
      setCierreDetalle(data);
    } catch (error) {
      alert(error.message || "No se pudo abrir el cierre.");
    }
  };

  const eliminarCierre = async (cierre) => {
    if (!window.confirm("¿Deseas eliminar este cierre? Las ventas, recargas y egresos no serán eliminados.")) return;
    try {
      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();
      const respuesta = await fetch(`${API_URL}/api/cierres/${cierre.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ institucion_id: Number(institucionId) }),
      });
      const data = await respuesta.json();
      if (!respuesta.ok) throw new Error(data.message || data.error || "No se pudo eliminar el cierre");
      await cargarCierres();
    } catch (error) {
      alert(error.message || "No se pudo eliminar el cierre.");
    }
  };

  const alternarSeleccionId = (setter, id, marcado) => {
    const numero = Number(id);
    setter((actual) => {
      const set = new Set((actual || []).map(Number));
      if (marcado) set.add(numero);
      else set.delete(numero);
      return Array.from(set);
    });
  };

  const eliminarProductosPruebaSeleccionados = async ({
    ids,
    origen = "menu",
  }) => {
    const seleccion = [...new Set((ids || []).map(Number).filter(Boolean))];

    if (!["SUPER_ADMIN", "ADMIN"].includes(rolActual)) {
      alert("Solo ADMIN o SUPER_ADMIN puede eliminar productos.");
      return;
    }

    if (!seleccion.length) {
      alert("Selecciona al menos un producto.");
      return;
    }

    const textoOrigen = origen === "stock" ? "Stock" : "Menú Cafetería";
    const confirmado = window.confirm(
      `¿Eliminar definitivamente ${seleccion.length} producto(s) seleccionado(s) desde ${textoOrigen}?\n\n` +
      "Se eliminarán también sus existencias y movimientos de inventario. " +
      "Por seguridad, el sistema NO permitirá borrar productos que ya tengan ventas registradas."
    );

    if (!confirmado) return;

    try {
      setEliminandoProductosPrueba(true);

      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();

      if (!token || !institucionId) {
        throw new Error("Sesión o institución no válida.");
      }

      const endpoint =
        origen === "stock"
          ? `${API_URL}/api/inventario/productos/eliminar-seleccionados`
          : `${API_URL}/api/productos/eliminar-seleccionados`;

      const respuesta = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          institucion_id: Number(institucionId),
          ids: seleccion,
        }),
      });

      const data = await respuesta.json().catch(() => ({}));

      if (!respuesta.ok) {
        throw new Error(
          data.message ||
          data.error ||
          "No se pudieron eliminar los productos seleccionados."
        );
      }

      setProductosMenuSeleccionadosBorrar([]);
      setProductosStockSeleccionadosBorrar([]);
      setProductosSeleccionados({});

      if (
        productoDetalle &&
        seleccion.includes(Number(productoDetalle.id))
      ) {
        setProductoDetalle(null);
      }

      if (
        productoEditando &&
        seleccion.includes(Number(productoEditando.id))
      ) {
        setProductoEditando(null);
        setMostrarFormularioProducto(false);
      }

      await Promise.all([
        cargarProductos(),
        cargarExistenciasInventario(),
      ]);

      alert(
        data.message ||
        `${seleccion.length} producto(s) eliminado(s) correctamente.`
      );
    } catch (error) {
      console.error("Error eliminando productos seleccionados:", error);
      alert(
        error.message ||
        "No se pudieron eliminar los productos seleccionados."
      );
    } finally {
      setEliminandoProductosPrueba(false);
    }
  };

  const eliminarProductosMenuSeleccionados = () =>
    eliminarProductosPruebaSeleccionados({
      ids: productosMenuSeleccionadosBorrar,
      origen: "menu",
    });

  const eliminarProductosStockSeleccionados = () =>
    eliminarProductosPruebaSeleccionados({
      ids: productosStockSeleccionadosBorrar,
      origen: "stock",
    });

  const eliminarVentasSeleccionadas = async () => {
    const ids = [...new Set((ventasSeleccionadasBorrar || []).map(Number).filter(Boolean))];

    if (!ids.length) {
      return alert("Selecciona al menos una venta.");
    }

    if (
      !window.confirm(
        `¿Eliminar ${ids.length} venta(s) seleccionada(s)?\n\n` +
        "El sistema procesará cada venta por separado. Las ventas que tengan " +
        "pagos/créditos relacionados se conservarán y se informarán al final."
      )
    ) {
      return;
    }

    try {
      setEliminandoPruebas(true);

      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();

      let eliminadas = [];
      let bloqueadas = [];

      for (const id of ids) {
        try {
          const respuesta = await fetch(
            `${API_URL}/api/ventas/eliminar-seleccionadas`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                institucion_id: Number(institucionId),
                ids: [Number(id)],
              }),
            }
          );

          const data = await respuesta.json().catch(() => ({}));

          if (!respuesta.ok) {
            bloqueadas.push({
              id: Number(id),
              motivo:
                data.message ||
                data.error ||
                "No se pudo eliminar esta venta.",
            });
            continue;
          }

          eliminadas.push(Number(id));
        } catch (errorVenta) {
          bloqueadas.push({
            id: Number(id),
            motivo:
              errorVenta.message ||
              "No se pudo eliminar esta venta.",
          });
        }
      }

      setVentasSeleccionadasBorrar(
        bloqueadas.map((item) => Number(item.id))
      );

      await Promise.all([
        cargarVentas(),
        cargarProductos(),
        cargarAlumnos(),
        cargarProfesores(),
      ]);

      let mensaje =
        `Proceso terminado.\n\n` +
        `Ventas eliminadas: ${eliminadas.length}\n` +
        `Ventas pendientes: ${bloqueadas.length}`;

      if (bloqueadas.length) {
        mensaje +=
          `\n\nPendientes:\n` +
          bloqueadas
            .slice(0, 10)
            .map((item) => `#${item.id}: ${item.motivo}`)
            .join("\n");

        if (bloqueadas.length > 10) {
          mensaje += `\n... y ${bloqueadas.length - 10} más.`;
        }
      }

      alert(mensaje);
    } catch (error) {
      alert(
        error.message ||
        "No se pudieron procesar las ventas seleccionadas."
      );
    } finally {
      setEliminandoPruebas(false);
    }
  };

  const eliminarOrdenesProfesorSeleccionadas = async () => {
    const ids = [
      ...new Set(
        (ordenesProfesorSeleccionadasBorrar || [])
          .map(Number)
          .filter((id) => Number.isInteger(id) && id > 0)
      ),
    ];

    if (!["SUPER_ADMIN", "ADMIN"].includes(rolActual)) {
      alert("Solo ADMIN o SUPER_ADMIN puede eliminar órdenes.");
      return;
    }

    if (!ids.length) {
      alert("Selecciona al menos una orden del profesor.");
      return;
    }

    if (
      !window.confirm(
        `¿Eliminar ${ids.length} orden(es) seleccionada(s) de este profesor?\n\n` +
          "El sistema usará la eliminación segura existente: revertirá stock y " +
          "ajustará saldo/cuenta por pagar cuando corresponda. Las órdenes que no " +
          "puedan eliminarse se conservarán y se informarán al final."
      )
    ) {
      return;
    }

    try {
      setEliminandoPruebas(true);

      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();

      if (!token || !institucionId) {
        throw new Error("Sesión o institución no válida.");
      }

      const eliminadas = [];
      const bloqueadas = [];

      for (const id of ids) {
        try {
          const respuesta = await fetch(
            `${API_URL}/api/ventas/eliminar-seleccionadas`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                institucion_id: Number(institucionId),
                ids: [Number(id)],
              }),
            }
          );

          const data = await respuesta.json().catch(() => ({}));

          if (!respuesta.ok) {
            bloqueadas.push({
              id: Number(id),
              motivo:
                data.message ||
                data.error ||
                "No se pudo eliminar esta orden.",
            });
            continue;
          }

          eliminadas.push(Number(id));
        } catch (errorOrden) {
          bloqueadas.push({
            id: Number(id),
            motivo:
              errorOrden.message ||
              "No se pudo eliminar esta orden.",
          });
        }
      }

      setOrdenesProfesorSeleccionadasBorrar(
        bloqueadas.map((item) => Number(item.id))
      );

      await Promise.all([
        cargarVentas(),
        cargarProductos(),
        cargarAlumnos(),
        cargarProfesores(),
      ]);

      let mensaje =
        `Proceso terminado.\n\n` +
        `Órdenes eliminadas: ${eliminadas.length}\n` +
        `Órdenes pendientes: ${bloqueadas.length}`;

      if (bloqueadas.length) {
        mensaje +=
          `\n\nPendientes:\n` +
          bloqueadas
            .slice(0, 10)
            .map((item) => `#${item.id}: ${item.motivo}`)
            .join("\n");

        if (bloqueadas.length > 10) {
          mensaje += `\n... y ${bloqueadas.length - 10} más.`;
        }
      }

      alert(mensaje);
    } catch (error) {
      console.error("Error eliminando órdenes del profesor:", error);
      alert(
        error.message ||
          "No se pudieron procesar las órdenes seleccionadas."
      );
    } finally {
      setEliminandoPruebas(false);
    }
  };

  const eliminarRecargasSeleccionadas = async () => {
    const ids = [...new Set(
      (recargasSeleccionadasBorrar || [])
        .map((id) => String(id || "").trim())
        .filter(Boolean)
    )];

    if (!ids.length) {
      alert("Selecciona al menos una recarga.");
      return;
    }

    if (
      !window.confirm(
        `¿Eliminar ${ids.length} recarga(s) seleccionada(s)?\n\n` +
        "El saldo y/o la cuenta por pagar se corregirán automáticamente."
      )
    ) {
      return;
    }

    try {
      setAnulandoRecargas(true);

      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();

      if (!token || !institucionId) {
        throw new Error("Sesión o institución no válida.");
      }

      for (const clave of ids) {
        const partes = clave.split("-");
        const prefijo = String(partes[0] || "").toUpperCase();
        const id = Number(partes[1]);

        if (!id || !["A", "P"].includes(prefijo)) {
          throw new Error(`Identificador de recarga inválido: ${clave}`);
        }

        const tipo = prefijo === "P" ? "profesor" : "alumno";

        const respuesta = await fetch(
          `${API_URL}/api/recargas/eliminar/${tipo}/${id}?institucion_id=${Number(institucionId)}`,
          {
            method: "DELETE",
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        const texto = await respuesta.text();
        let data = {};

        try {
          data = texto ? JSON.parse(texto) : {};
        } catch (_) {
          data = { message: texto };
        }

        if (!respuesta.ok) {
          const mensajeError =
            data.message ||
            data.error ||
            `No se pudo eliminar ${clave} (HTTP ${respuesta.status}).`;

          const saldoUtilizado =
            prefijo === "A" &&
            respuesta.status === 409 &&
            /saldo.*utilizado|utilizada en compras|ya fue utilizado/i.test(
              String(mensajeError)
            );

          if (saldoUtilizado) {
            const corregir = window.confirm(
              `${mensajeError}\n\n` +
              "Esta recarga fue registrada al alumno equivocado y parte del saldo ya se consumió.\n\n" +
              "¿Deseas CORREGIR LA RECARGA?\n\n" +
              "El sistema NO borrará las ventas. Retirará el saldo que todavía esté disponible, " +
              "anulará la recarga y convertirá únicamente el valor ya consumido en cuenta por pagar " +
              "del alumno para conservar la contabilidad."
            );

            if (!corregir) {
              throw new Error(mensajeError);
            }

            const correccion = await fetch(
              `${API_URL}/api/recargas/corregir/alumno/${id}`,
              {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                  institucion_id: Number(institucionId),
                  motivo: "RECARGA REGISTRADA AL ALUMNO EQUIVOCADO",
                }),
              }
            );

            const dataCorreccion = await correccion
              .json()
              .catch(() => ({}));

            if (!correccion.ok) {
              throw new Error(
                dataCorreccion.message ||
                dataCorreccion.error ||
                "No se pudo corregir la recarga errónea."
              );
            }

            alert(
              `${dataCorreccion.message || "Recarga corregida."}\n\n` +
              `Saldo retirado: $${Number(
                dataCorreccion.saldo_retirado || 0
              ).toFixed(2)}\n` +
              `Saldo ya consumido: $${Number(
                dataCorreccion.saldo_ya_consumido || 0
              ).toFixed(2)}\n` +
              `Cuenta por pagar generada: $${Number(
                dataCorreccion.cuenta_por_pagar_generada || 0
              ).toFixed(2)}`
            );

            continue;
          }

          throw new Error(mensajeError);
        }
      }

      setRecargasSeleccionadasBorrar([]);

      await Promise.all([
        cargarRecargas(),
        cargarAlumnos(),
        cargarProfesores(),
      ]);

      alert("Recarga eliminada correctamente.");
    } catch (error) {
      console.error("Error eliminando recarga seleccionada:", error);
      alert(error.message || "No se pudo eliminar la recarga.");
    } finally {
      setAnulandoRecargas(false);
    }
  };

  const corregirMontoRecargaSeleccionada = async () => {
    if (!["SUPER_ADMIN", "ADMIN"].includes(rolActual)) {
      alert("Esta acción está disponible únicamente para administradores.");
      return;
    }

    const ids = [...new Set(
      (recargasSeleccionadasBorrar || [])
        .map((id) => String(id || "").trim())
        .filter(Boolean)
    )];

    if (ids.length !== 1) {
      alert("Selecciona únicamente una recarga de alumno para corregir su monto.");
      return;
    }

    const clave = ids[0];
    const partes = clave.split("-");
    const prefijo = String(partes[0] || "").toUpperCase();
    const id = Number(partes[1]);

    if (prefijo !== "A" || !id) {
      alert("La corrección de monto está disponible únicamente para recargas de alumnos.");
      return;
    }

    const recargaSeleccionada = (recargas || []).find(
      (item) => String(item?.id || "") === clave
    );

    const montoActual = Number(
      recargaSeleccionada?.dinero_entregado ??
      recargaSeleccionada?.monto ??
      recargaSeleccionada?.dinero_recargado ??
      0
    );

    if (!Number.isFinite(montoActual) || montoActual <= 0) {
      alert("No se pudo determinar el monto actual de la recarga seleccionada.");
      return;
    }

    const entrada = window.prompt(
      `Recarga #${clave}\nMonto actual: $${montoActual.toFixed(2)}\n\nIngresa el monto correcto:`,
      montoActual.toFixed(2)
    );

    if (entrada === null) return;

    const nuevoMonto = Number(String(entrada).replace(",", ".").trim());

    if (!Number.isFinite(nuevoMonto) || nuevoMonto <= 0) {
      alert("Ingresa un monto correcto mayor a $0.00.");
      return;
    }

    if (nuevoMonto >= montoActual - 0.000001) {
      alert(
        `El monto corregido debe ser menor al actual ($${montoActual.toFixed(2)}).`
      );
      return;
    }

    const diferencia = montoActual - nuevoMonto;

    if (
      !window.confirm(
        `¿Confirmas la corrección de la recarga #${clave}?\n\n` +
        `Monto registrado: $${montoActual.toFixed(2)}\n` +
        `Monto correcto: $${nuevoMonto.toFixed(2)}\n` +
        `Diferencia a corregir: $${diferencia.toFixed(2)}\n\n` +
        "No se borrarán ventas ni el comprobante histórico. El sistema ajustará únicamente la diferencia."
      )
    ) {
      return;
    }

    try {
      setCorrigiendoMontoRecarga(true);

      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();

      if (!token || !institucionId) {
        throw new Error("Sesión o institución no válida.");
      }

      const respuesta = await fetch(
        `${API_URL}/api/recargas/corregir-monto/alumno/${id}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            institucion_id: Number(institucionId),
            nuevo_monto: nuevoMonto,
            motivo: "CORRECCIÓN DE MONTO POR ADMIN",
          }),
        }
      );

      const data = await respuesta.json().catch(() => ({}));

      if (!respuesta.ok) {
        throw new Error(
          data.message || data.error || "No se pudo corregir el monto de la recarga."
        );
      }

      setRecargasSeleccionadasBorrar([]);

      await Promise.all([
        cargarRecargas(),
        cargarAlumnos(),
        cargarProfesores(),
      ]);

      alert(
        `${data.message || "Monto de recarga corregido correctamente."}\n\n` +
        `Recarga: #A-${id}\n` +
        `Monto anterior: $${Number(data.monto_anterior || montoActual).toFixed(2)}\n` +
        `Monto correcto: $${Number(data.monto_nuevo || nuevoMonto).toFixed(2)}\n` +
        `Diferencia corregida: $${Number(data.diferencia_corregida || diferencia).toFixed(2)}\n` +
        `Saldo retirado: $${Number(data.saldo_retirado || 0).toFixed(2)}\n` +
        `Cuenta por pagar generada: $${Number(data.cuenta_por_pagar_generada || 0).toFixed(2)}`
      );
    } catch (error) {
      console.error("Error corrigiendo monto de recarga:", error);
      alert(error.message || "No se pudo corregir el monto de la recarga.");
    } finally {
      setCorrigiendoMontoRecarga(false);
    }
  };

  const eliminarCierresSeleccionados = async () => {
    if (!cierresSeleccionadosBorrar.length) return alert("Selecciona al menos un cierre.");
    if (!window.confirm(`¿Eliminar ${cierresSeleccionadosBorrar.length} cierre(s) seleccionado(s)? No se eliminarán automáticamente ventas, recargas ni egresos.`)) return;

    try {
      setEliminandoPruebas(true);
      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();
      const respuesta = await fetch(`${API_URL}/api/cierres/eliminar-seleccionados`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ institucion_id: Number(institucionId), ids: cierresSeleccionadosBorrar }),
      });
      const data = await respuesta.json();
      if (!respuesta.ok) throw new Error(data.message || "No se pudieron eliminar los cierres seleccionados");
      setCierresSeleccionadosBorrar([]);
      await cargarCierres();
      alert(data.message || "Cierres eliminados correctamente.");
    } catch (error) {
      alert(error.message || "No se pudieron eliminar los cierres seleccionados.");
    } finally {
      setEliminandoPruebas(false);
    }
  };

  const eliminarJornadasSeleccionadas = async () => {
    if (!jornadasSeleccionadasBorrar.length) return alert("Selecciona al menos una jornada.");
    if (!window.confirm(`¿Eliminar ${jornadasSeleccionadasBorrar.length} jornada(s) seleccionada(s)? Solo se borrarán si ya no tienen cierre ni ventas relacionadas.`)) return;

    try {
      setEliminandoPruebas(true);
      const token = localStorage.getItem("token");
      const institucionId = obtenerInstitucionActivaId();
      const ids = [...jornadasSeleccionadasBorrar];
      const respuesta = await fetch(`${API_URL}/api/jornadas/eliminar-seleccionadas`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ institucion_id: Number(institucionId), ids }),
      });
      const data = await respuesta.json();
      if (!respuesta.ok) throw new Error(data.message || "No se pudieron eliminar las jornadas seleccionadas");

      if (jornadaActiva?.id && ids.map(Number).includes(Number(jornadaActiva.id))) {
        localStorage.removeItem("jornadaActiva");
        setJornadaActiva(null);
      }
      setJornadasSeleccionadasBorrar([]);
      await cargarCierres();
      alert(data.message || "Jornadas eliminadas correctamente.");
    } catch (error) {
      alert(error.message || "No se pudieron eliminar las jornadas seleccionadas.");
    } finally {
      setEliminandoPruebas(false);
    }
  };

  useEffect(() => {
    if (!usuario || !institucionActivaId) return;
    if (vista === "egresos_diarios") cargarEgresos();
    if (vista === "reporte_cierre") cargarCierres();
  }, [vista, institucionActivaId]);

  const cerrarSesion = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("accesoOperativo");
    localStorage.removeItem("usuario");
    localStorage.removeItem("institucionSeleccionadaId");
    localStorage.removeItem("jornadaActiva");
    setUsuario(null);
    setJornadaActiva(null);setPuntosOperacion([]);setMostrarSelectorJornada(false);
    setResumen(null);
    setProductos([]);
    setAlumnos([]);
    setProfesores([]);
    setProfesorDetalle(null);
    setCreditosProfesores([]);
    setRecargas([]);
    setVentas([]);
    setCorreo("");
    setPassword("");
    setMensaje("");
    setVista("dashboard");
    setInstitucionSeleccionadaId(null);
    setLoginPuntoId("ADMIN");
    setLoginPuntosOperacion([]);
    setLoginInstitucionId("");
    setVistaVentasInterna("consultar");
    setVistaRecargasInterna("lista");
    limpiarFormularioAlumno();
    limpiarFormularioProducto();
    limpiarFormularioRecarga();
    limpiarFormularioVenta();
    limpiarFiltrosVentas();
    limpiarFiltrosRecargas();
    limpiarFiltrosCierreCaja();
  };

const parametrosAccesoPublico = new URLSearchParams(window.location.search);

const esConsultaPublicaAlumno =
  parametrosAccesoPublico.get("consulta") === "alumno";

const esPortalPadresPublico =
  parametrosAccesoPublico.get("portal") === "padres";

if (esConsultaPublicaAlumno) {
  return <ConsultaAlumnoPublica API_URL={API_URL} />;
}

if (esPortalPadresPublico && !esRolPortal) {
  return (
    <div
      style={{
        minHeight: "100vh",
        background:
          "linear-gradient(135deg, #eff6ff 0%, #f8fafc 55%, #eef2ff 100%)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 520,
          background: "#ffffff",
          borderRadius: 24,
          padding: "34px 34px 30px",
          boxShadow: "0 24px 70px rgba(15, 23, 42, 0.14)",
          border: "1px solid #e2e8f0",
        }}
      >
        <div style={{ textAlign: "center", marginBottom: 26 }}>
          <div
            onClick={registrarClickAccesoAdminPadres}
            title=""
            style={{
              display: "inline-flex",
              cursor: "default",
              userSelect: "none",
              alignItems: "center",
              justifyContent: "center",
              width: 62,
              height: 62,
              borderRadius: 18,
              background: "#1d4ed8",
              color: "#ffffff",
              fontWeight: 900,
              fontSize: 25,
              marginBottom: 14,
            }}
          >
            P
          </div>

          <h1
            style={{
              margin: 0,
              color: "#0f172a",
              fontSize: 30,
              fontWeight: 900,
            }}
          >
            Portal de Padres
          </h1>

          <p
            style={{
              margin: "10px 0 0",
              color: "#64748b",
              fontSize: 15,
              lineHeight: 1.5,
            }}
          >
            Consulta saldo, consumos y recargas de tus hijos.
          </p>

          {!appPadresInstalada && (
            <button
              type="button"
              onClick={instalarAppPadres}
              style={{
                marginTop: 14,
                padding: "10px 15px",
                borderRadius: 12,
                border: "1px solid #bfdbfe",
                background: "#eff6ff",
                color: "#1d4ed8",
                fontWeight: 800,
                cursor: "pointer",
              }}
            >
              📲 Instalar POS NUBE Padres
            </button>
          )}

          {mensajeInstalacionPadres && (
            <div
              style={{
                marginTop: 10,
                padding: "9px 11px",
                borderRadius: 10,
                background: "#f0fdf4",
                border: "1px solid #bbf7d0",
                color: "#166534",
                fontSize: 13,
                fontWeight: 700,
                lineHeight: 1.4,
              }}
            >
              {mensajeInstalacionPadres}
            </div>
          )}
        </div>

        {!mostrarRegistroPadrePortal ? (
          <>
            <form onSubmit={handleLoginPortalPadres} style={styles.form}>
              <label style={styles.label}>Institución</label>
              <select
                value={loginInstitucionId}
                onChange={(e) => setLoginInstitucionId(e.target.value)}
                style={styles.input}
                required
              >
                <option value="">Seleccione una institución</option>
                {INSTITUCIONES.map((inst) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.nombre}
                  </option>
                ))}
              </select>

              <label style={styles.label}>Cédula o correo</label>
              <input
                type="text"
                value={correo}
                onChange={(e) => setCorreo(e.target.value)}
                style={styles.input}
                placeholder="Cédula o correo registrado"
                required
              />

              <label style={styles.label}>Contraseña</label>
              <div style={styles.passwordWrap}>
                <input
                  type={verPasswordLogin ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  style={styles.inputPassword}
                  placeholder="Contraseña"
                  required
                />
                <button
                  type="button"
                  style={styles.eyeButton}
                  onClick={() => setVerPasswordLogin(!verPasswordLogin)}
                >
                  {verPasswordLogin ? "Ocultar" : "Ver"}
                </button>
              </div>

              <button
                type="submit"
                style={{ ...styles.button, marginTop: 10 }}
                disabled={cargando}
              >
                {cargando ? "Ingresando..." : "Ingresar al Portal de Padres"}
              </button>
            </form>

            <div style={{ marginTop: 18, textAlign: "center" }}>
              <p style={{ margin: "0 0 8px", color: "#64748b", fontSize: 13 }}>
                ¿Es tu primera vez en el Portal?
              </p>
              <button
                type="button"
                style={styles.linkButton}
                onClick={() => {
                  setMostrarRegistroPadrePortal(true);
                  setMostrarRecuperarAccesoPadre(false);
                  setMensaje("");
                  setMensajeRegistroPadre("");
                  setMensajeRecuperarAccesoPadre("");
                }}
              >
                Crear mi cuenta
              </button>

              <div style={{ marginTop: 10 }}>
                <button
                  type="button"
                  style={styles.linkButton}
                  onClick={() => {
                    setMostrarRecuperarAccesoPadre((actual) => !actual);
                    setMensaje("");
                    setMensajeRecuperarAccesoPadre("");
                  }}
                >
                  {mostrarRecuperarAccesoPadre
                    ? "Cancelar recuperación"
                    : "¿Olvidaste tu contraseña o correo de acceso?"}
                </button>
              </div>

              <p
                style={{
                  margin: "10px 0 0",
                  color: "#64748b",
                  fontSize: 12,
                  lineHeight: 1.45,
                }}
              >
                Tu cédula también funciona como usuario para ingresar.
              </p>
            </div>

            {mostrarRecuperarAccesoPadre && (
              <form
                onSubmit={handleRecuperarAccesoPortalPadres}
                style={{
                  ...styles.form,
                  marginTop: 18,
                  padding: 16,
                  border: "1px solid #cbd5e1",
                  borderRadius: 12,
                  background: "#f8fafc",
                }}
              >
                <h3 style={{ margin: "0 0 6px", color: "#0f172a" }}>
                  Recuperar o cambiar acceso
                </h3>

                <p
                  style={{
                    margin: "0 0 14px",
                    color: "#64748b",
                    fontSize: 12,
                    lineHeight: 1.45,
                  }}
                >
                  Confirma tu cédula y el correo registrado. Puedes cambiar la
                  contraseña y, si deseas, también el correo de acceso.
                </p>

                <label style={styles.label}>Cédula del representante</label>
                <input
                  type="text"
                  value={recuperarAccesoPadre.cedula}
                  onChange={(e) =>
                    setRecuperarAccesoPadre((prev) => ({
                      ...prev,
                      cedula: e.target.value,
                    }))
                  }
                  style={styles.input}
                  placeholder="Número de cédula"
                  required
                />

                <label style={styles.label}>Correo actualmente registrado</label>
                <input
                  type="email"
                  value={recuperarAccesoPadre.correo_verificacion}
                  onChange={(e) =>
                    setRecuperarAccesoPadre((prev) => ({
                      ...prev,
                      correo_verificacion: e.target.value,
                    }))
                  }
                  style={styles.input}
                  placeholder="Correo usado en la cuenta"
                  required
                />

                <label style={styles.label}>
                  Nuevo correo de acceso (opcional)
                </label>
                <input
                  type="email"
                  value={recuperarAccesoPadre.nuevo_correo}
                  onChange={(e) =>
                    setRecuperarAccesoPadre((prev) => ({
                      ...prev,
                      nuevo_correo: e.target.value,
                    }))
                  }
                  style={styles.input}
                  placeholder="Déjalo vacío si conservarás el mismo correo"
                />

                <label style={styles.label}>Nueva contraseña</label>
                <input
                  type="password"
                  value={recuperarAccesoPadre.nueva_password}
                  onChange={(e) =>
                    setRecuperarAccesoPadre((prev) => ({
                      ...prev,
                      nueva_password: e.target.value,
                    }))
                  }
                  style={styles.input}
                  placeholder="Mínimo 8 caracteres"
                  minLength={8}
                  required
                />

                <label style={styles.label}>Confirmar nueva contraseña</label>
                <input
                  type="password"
                  value={recuperarAccesoPadre.confirmar_password}
                  onChange={(e) =>
                    setRecuperarAccesoPadre((prev) => ({
                      ...prev,
                      confirmar_password: e.target.value,
                    }))
                  }
                  style={styles.input}
                  placeholder="Repite la nueva contraseña"
                  minLength={8}
                  required
                />

                <button
                  type="submit"
                  style={{ ...styles.button, marginTop: 10 }}
                  disabled={cargandoRecuperarAccesoPadre}
                >
                  {cargandoRecuperarAccesoPadre
                    ? "Actualizando..."
                    : "Actualizar acceso"}
                </button>

                {mensajeRecuperarAccesoPadre && (
                  <div style={{ ...styles.message, marginTop: 12 }}>
                    {mensajeRecuperarAccesoPadre}
                  </div>
                )}
              </form>
            )}

            {mensaje && (
              <div
                style={
                  String(mensaje)
                    .toLowerCase()
                    .includes("cuenta creada correctamente")
                    ? {
                        marginTop: 16,
                        padding: "12px 14px",
                        borderRadius: 10,
                        background: "#ecfdf5",
                        border: "1px solid #10b981",
                        color: "#166534",
                        fontWeight: 800,
                        lineHeight: 1.45,
                        textAlign: "center",
                      }
                    : styles.message
                }
              >
                {mensaje}
              </div>
            )}
          </>
        ) : (
          <>
            <h2 style={{ ...styles.title, fontSize: 23, marginBottom: 6 }}>
              Crear cuenta de padre
            </h2>
            <p style={{ ...styles.subtitle, marginBottom: 18 }}>
              Crea tu cuenta directamente. Después de iniciar sesión entrarás
              al Panel de Padres y desde allí podrás vincular a tu hijo.
            </p>

            <form onSubmit={handleRegistroPortalPadres} style={styles.form}>
              <label style={styles.label}>Institución</label>
              <select
                value={loginInstitucionId}
                onChange={(e) => setLoginInstitucionId(e.target.value)}
                style={styles.input}
                required
              >
                <option value="">Seleccione una institución</option>
                {INSTITUCIONES.map((inst) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.nombre}
                  </option>
                ))}
              </select>

              <label style={styles.label}>Cédula del representante</label>
              <input
                type="text"
                value={registroPadrePortal.cedula}
                onChange={(e) =>
                  setRegistroPadrePortal({
                    ...registroPadrePortal,
                    cedula: e.target.value,
                  })
                }
                style={styles.input}
                placeholder="Número de cédula"
                required
              />

              <label style={styles.label}>Nombres del representante</label>
              <input
                type="text"
                value={registroPadrePortal.nombres}
                onChange={(e) =>
                  setRegistroPadrePortal({
                    ...registroPadrePortal,
                    nombres: e.target.value,
                  })
                }
                style={styles.input}
                placeholder="Nombres"
                required
              />

              <label style={styles.label}>Apellidos del representante</label>
              <input
                type="text"
                value={registroPadrePortal.apellidos}
                onChange={(e) =>
                  setRegistroPadrePortal({
                    ...registroPadrePortal,
                    apellidos: e.target.value,
                  })
                }
                style={styles.input}
                placeholder="Apellidos"
                required
              />

              <label style={styles.label}>Correo electrónico</label>
              <input
                type="email"
                value={registroPadrePortal.correo}
                onChange={(e) =>
                  setRegistroPadrePortal({
                    ...registroPadrePortal,
                    correo: e.target.value,
                  })
                }
                style={styles.input}
                placeholder="Correo para ingresar al Portal"
                required
              />

              <label style={styles.label}>Crear contraseña</label>
              <div style={styles.passwordWrap}>
                <input
                  type={verPasswordNueva ? "text" : "password"}
                  value={registroPadrePortal.password}
                  onChange={(e) =>
                    setRegistroPadrePortal({
                      ...registroPadrePortal,
                      password: e.target.value,
                    })
                  }
                  style={styles.inputPassword}
                  minLength={8}
                  required
                />
                <button
                  type="button"
                  style={styles.eyeButton}
                  onClick={() => setVerPasswordNueva(!verPasswordNueva)}
                >
                  {verPasswordNueva ? "Ocultar" : "Ver"}
                </button>
              </div>

              <label style={styles.label}>Confirmar contraseña</label>
              <div style={styles.passwordWrap}>
                <input
                  type={verPasswordConfirmar ? "text" : "password"}
                  value={registroPadrePortal.confirmar_password}
                  onChange={(e) =>
                    setRegistroPadrePortal({
                      ...registroPadrePortal,
                      confirmar_password: e.target.value,
                    })
                  }
                  style={styles.inputPassword}
                  minLength={8}
                  required
                />
                <button
                  type="button"
                  style={styles.eyeButton}
                  onClick={() => setVerPasswordConfirmar(!verPasswordConfirmar)}
                >
                  {verPasswordConfirmar ? "Ocultar" : "Ver"}
                </button>
              </div>

              <button
                type="submit"
                style={{ ...styles.button, marginTop: 10 }}
                disabled={cargandoRegistroPadre}
              >
                {cargandoRegistroPadre
                  ? "Creando cuenta..."
                  : "Crear mi cuenta"}
              </button>
            </form>

            <button
              type="button"
              style={{ ...styles.linkButton, marginTop: 14 }}
              onClick={() => {
                setMostrarRegistroPadrePortal(false);
                setMensajeRegistroPadre("");
              }}
            >
              ← Ya tengo cuenta
            </button>

            {mensajeRegistroPadre && (
              <div
                style={
                  String(mensajeRegistroPadre)
                    .toLowerCase()
                    .includes("cuenta creada correctamente")
                    ? {
                        marginTop: 16,
                        padding: "12px 14px",
                        borderRadius: 10,
                        background: "#ecfdf5",
                        border: "1px solid #10b981",
                        color: "#166534",
                        fontWeight: 800,
                        lineHeight: 1.45,
                        textAlign: "center",
                      }
                    : styles.message
                }
              >
                {mensajeRegistroPadre}
              </div>
            )}
          </>
        )}

      </div>
    </div>
  );
}

if (!usuario) {
  return (
    <div style={styles.page}>
      <div style={styles.loginCard}>
        {!mostrarCambiarAcceso && !mostrarCrearCuenta ? (
          <>
            <h1 style={styles.title}>¡Bienvenido a POSNUBE!</h1>
            <p style={styles.subtitle}>
              Selecciona la institución e inicia sesión.
            </p>

            <form onSubmit={handleLogin} style={styles.form}>
              <label style={styles.label}>Institución</label>
              <select
                value={loginInstitucionId}
                onChange={async (e) => {
                  const valor = e.target.value;
                  setLoginInstitucionId(valor);
                  setLoginPuntoId("ADMIN");
                  await cargarPuntosLoginPublicos(valor);
                }}
                style={styles.input}
                required
              >
                <option value="">Seleccione una institución</option>
                {INSTITUCIONES.map((inst) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.nombre}
                  </option>
                ))}
              </select>

              <label style={styles.label}>Acceso / ubicación</label>
              <select
                value={loginPuntoId}
                onChange={(e) => setLoginPuntoId(e.target.value)}
                style={styles.input}
                disabled={!loginInstitucionId || cargandoLoginPuntos}
                required
              >
                <option value="ADMIN">ADMINISTRACIÓN</option>
                {loginPuntosOperacion.map((punto) => (
                  <option key={punto.id} value={punto.id}>
                    {punto.nombre}
                  </option>
                ))}
              </select>

              {loginInstitucionId && (
                <div
                  style={{
                    padding: 10,
                    borderRadius: 9,
                    background: loginPuntoId === "ADMIN" ? "#eff6ff" : "#f0fdf4",
                    color: loginPuntoId === "ADMIN" ? "#1e40af" : "#166534",
                    fontSize: 13,
                    lineHeight: 1.45,
                  }}
                >
                  {loginPuntoId === "ADMIN"
                    ? "Acceso administrativo: configuración, usuarios, reportes y supervisión. No utiliza jornadas."
                    : "Acceso operativo: valida las credenciales del operador y habilita esta ubicación de trabajo."}
                </div>
              )}

              <label style={styles.label}>Correo electrónico</label>
              <input
                type="email"
                value={correo}
                onChange={(e) => setCorreo(e.target.value)}
                style={styles.input}
                required
              />

              <label style={styles.label}>Contraseña</label>
              <div style={styles.passwordWrap}>
                <input
  type={verPasswordLogin ? "text" : "password"}
  placeholder="Contraseña"
  value={password}
  onChange={(e) => setPassword(e.target.value)}
  style={styles.inputPassword}
  required
/>
                <button
                  type="button"
                  style={styles.eyeButton}
                  onClick={() => setVerPasswordLogin(!verPasswordLogin)}
                >
                  {verPasswordLogin ? "Ocultar" : "Ver"}
                </button>
              </div>

              <div style={styles.loginExtraRow}>
                <button
                  type="button"
                  style={styles.linkButton}
                  onClick={() => {
                    setMostrarCambiarAcceso(true);
                    setMostrarCrearCuenta(false);
                  }}
                >
                  Cambiar usuario / contraseña
                </button>

                <button
                  type="button"
                  style={styles.linkButton}
                  onClick={() => {
                    setMostrarCrearCuenta(true);
                    setMostrarCambiarAcceso(false);
                  }}
                >
                  Crear cuenta
                </button>
              </div>

              <button type="submit" style={styles.button} disabled={cargando}>
                {cargando
                  ? "Ingresando..."
                  : loginPuntoId === "ADMIN"
                  ? "Ingresar a administración"
                  : "Ingresar"}
              </button>
            </form>

            {mensaje && (
              <div
                style={
                  String(mensaje).includes("Caja cerrada")
                    ? {
                        marginTop: 14,
                        padding: 12,
                        borderRadius: 10,
                        background: "#ecfdf5",
                        border: "1px solid #10b981",
                        color: "#065f46",
                        fontWeight: 800,
                        lineHeight: 1.45,
                      }
                    : styles.message
                }
              >
                {mensaje}
              </div>
            )}

            <div
              style={{
                marginTop: 22,
                paddingTop: 18,
                borderTop: "1px solid #e2e8f0",
                textAlign: "center",
              }}
            >
              <p
                style={{
                  margin: "0 0 10px",
                  color: "#64748b",
                  fontSize: 13,
                }}
              >
                ¿Eres padre o representante?
              </p>
              <a
                href={`${window.location.pathname}?portal=padres`}
                style={{
                  display: "inline-block",
                  padding: "10px 14px",
                  borderRadius: 10,
                  background: "#eff6ff",
                  color: "#1d4ed8",
                  fontWeight: 800,
                  textDecoration: "none",
                  border: "1px solid #bfdbfe",
                }}
              >
                Entrar al Portal de Padres
              </a>
            </div>
          </>
        ) : mostrarCambiarAcceso ? (
          <>
            <h1 style={styles.title}>Cambiar acceso</h1>

            <form onSubmit={handleCambiarAcceso} style={styles.form}>
              <select
                value={cambiarAccesoForm.institucion_id}
                onChange={(e) =>
                  setCambiarAccesoForm({
                    ...cambiarAccesoForm,
                    institucion_id: e.target.value,
                  })
                }
                style={styles.input}
                required
              >
                <option value="">Seleccione institución</option>
                {INSTITUCIONES.map((inst) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.nombre}
                  </option>
                ))}
              </select>

              <input
                type="email"
                placeholder="Correo actual"
                value={cambiarAccesoForm.correo_actual}
                onChange={(e) =>
                  setCambiarAccesoForm({
                    ...cambiarAccesoForm,
                    correo_actual: e.target.value,
                  })
                }
                style={styles.input}
                required
              />

              <div style={styles.passwordWrap}>
                <input
                  type={verPasswordActual ? "text" : "password"}
                  placeholder="Contraseña actual"
                  value={cambiarAccesoForm.password_actual}
                  onChange={(e) =>
                    setCambiarAccesoForm({
                      ...cambiarAccesoForm,
                      password_actual: e.target.value,
                    })
                  }
                  style={styles.inputPassword}
                  required
                />
                <button
                  type="button"
                  style={styles.eyeButton}
                  onClick={() => setVerPasswordActual(!verPasswordActual)}
                >
                  {verPasswordActual ? "Ocultar" : "Ver"}
                </button>
              </div>

              <input
                type="email"
                placeholder="Nuevo correo"
                value={cambiarAccesoForm.nuevo_correo}
                onChange={(e) =>
                  setCambiarAccesoForm({
                    ...cambiarAccesoForm,
                    nuevo_correo: e.target.value,
                  })
                }
                style={styles.input}
                required
              />

              <div style={styles.passwordWrap}>
                <input
                  type={verPasswordNueva ? "text" : "password"}
                  placeholder="Nueva contraseña"
                  value={cambiarAccesoForm.nueva_password}
                  onChange={(e) =>
                    setCambiarAccesoForm({
                      ...cambiarAccesoForm,
                      nueva_password: e.target.value,
                    })
                  }
                  style={styles.inputPassword}
                  required
                />
                <button
                  type="button"
                  style={styles.eyeButton}
                  onClick={() => setVerPasswordNueva(!verPasswordNueva)}
                >
                  {verPasswordNueva ? "Ocultar" : "Ver"}
                </button>
              </div>

              <div style={styles.passwordWrap}>
                <input
                  type={verPasswordConfirmar ? "text" : "password"}
                  placeholder="Confirmar contraseña"
                  value={cambiarAccesoForm.confirmar_password}
                  onChange={(e) =>
                    setCambiarAccesoForm({
                      ...cambiarAccesoForm,
                      confirmar_password: e.target.value,
                    })
                  }
                  style={styles.inputPassword}
                  required
                />
                <button
                  type="button"
                  style={styles.eyeButton}
                  onClick={() =>
                    setVerPasswordConfirmar(!verPasswordConfirmar)
                  }
                >
                  {verPasswordConfirmar ? "Ocultar" : "Ver"}
                </button>
              </div>

              <button
                type="submit"
                style={styles.button}
                disabled={cargandoCambiarAcceso}
              >
                {cargandoCambiarAcceso ? "Guardando..." : "Guardar cambios"}
              </button>

              <button
                type="button"
                style={styles.outlineButton}
                onClick={() => {
                  setMostrarCambiarAcceso(false);
                  setMensajeCambiarAcceso("");
                }}
              >
                Volver
              </button>
            </form>

            {mensajeCambiarAcceso && (
              <p style={styles.message}>{mensajeCambiarAcceso}</p>
            )}
          </>
        ) : (
          <>
            <h1 style={styles.title}>Crear cuenta</h1>

            <form onSubmit={handleCrearCuenta} style={styles.form}>
              <select
                value={crearCuentaForm.institucion_id}
                onChange={(e) =>
                  setCrearCuentaForm({
                    ...crearCuentaForm,
                    institucion_id: e.target.value,
                  })
                }
                style={styles.input}
                required
              >
                <option value="">Seleccione institución</option>
                {INSTITUCIONES.map((inst) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.nombre}
                  </option>
                ))}
              </select>

              <input
                type="text"
                placeholder="Nombre"
                value={crearCuentaForm.nombre}
                onChange={(e) =>
                  setCrearCuentaForm({
                    ...crearCuentaForm,
                    nombre: e.target.value,
                  })
                }
                style={styles.input}
                required
              />

              <input
                type="email"
                placeholder="Correo"
                value={crearCuentaForm.correo}
                onChange={(e) =>
                  setCrearCuentaForm({
                    ...crearCuentaForm,
                    correo: e.target.value,
                  })
                }
                style={styles.input}
                required
              />

              <div style={styles.passwordWrap}>
                <input
                  type={verPasswordNueva ? "text" : "password"}
                  placeholder="Contraseña"
                  value={crearCuentaForm.password}
                  onChange={(e) =>
                    setCrearCuentaForm({
                      ...crearCuentaForm,
                      password: e.target.value,
                    })
                  }
                  style={styles.inputPassword}
                  required
                />
                <button
                  type="button"
                  style={styles.eyeButton}
                  onClick={() => setVerPasswordNueva(!verPasswordNueva)}
                >
                  {verPasswordNueva ? "Ocultar" : "Ver"}
                </button>
              </div>

              <div style={styles.passwordWrap}>
                <input
                  type={verPasswordConfirmar ? "text" : "password"}
                  placeholder="Confirmar contraseña"
                  value={crearCuentaForm.confirmar_password}
                  onChange={(e) =>
                    setCrearCuentaForm({
                      ...crearCuentaForm,
                      confirmar_password: e.target.value,
                    })
                  }
                  style={styles.inputPassword}
                  required
                />
                <button
                  type="button"
                  style={styles.eyeButton}
                  onClick={() =>
                    setVerPasswordConfirmar(!verPasswordConfirmar)
                  }
                >
                  {verPasswordConfirmar ? "Ocultar" : "Ver"}
                </button>
              </div>

              <button
                type="submit"
                style={styles.button}
                disabled={cargandoCrearCuenta}
              >
                {cargandoCrearCuenta ? "Creando..." : "Crear cuenta"}
              </button>

              <button
                type="button"
                style={styles.outlineButton}
                onClick={() => {
                  setMostrarCrearCuenta(false);
                  setMensajeCrearCuenta("");
                }}
              >
                Volver
              </button>
            </form>

            {mensajeCrearCuenta && (
              <p style={styles.message}>{mensajeCrearCuenta}</p>
            )}
          </>
        )}
      </div>
    </div>
  );
}

  if (esRolPortal) {
    return (
      <PortalUsuarioModulo
        API_URL={API_URL}
        usuario={usuario}
        onCerrarSesion={cerrarSesion}
      />
    );
  }

  return (
    <div
      style={{
        ...styles.appShell,
        gridTemplateColumns: esPantallaCompacta
          ? "minmax(0, 1fr)"
          : styles.appShell.gridTemplateColumns,
      }}
    >
      {cargandoEstadoOperativoCaja&&(
        <div
          style={{
            position:"fixed",
            right:18,
            bottom:18,
            zIndex:200001,
            background:"#0f172a",
            color:"#fff",
            borderRadius:10,
            padding:"9px 12px",
            fontSize:12,
            fontWeight:800,
          }}
        >
          Validando estado de caja...
        </div>
      )}

      {false && ["ENCARGADO_LOCAL","CAJERO"].includes(rolActual) &&
       !jornadaActiva?.id &&
       estadoOperativoCaja?.estado_operativo!=="OPERATIVA" &&
       !cargandoEstadoOperativoCaja && (
        <div
          style={{
            position:"fixed",
            inset:0,
            zIndex:200600,
            background:"rgba(15,23,42,0.72)",
            display:"flex",
            alignItems:"center",
            justifyContent:"center",
            padding:16,
          }}
        >
          <div
            style={{
              width:"min(460px, 100%)",
              background:"#ffffff",
              borderRadius:18,
              padding:22,
              boxShadow:"0 20px 60px rgba(0,0,0,.35)",
              textAlign:"center",
              border:"2px solid #2563eb",
            }}
          >
            <div
              style={{
                width:58,
                height:58,
                margin:"0 auto 12px",
                borderRadius:16,
                background:"#dbeafe",
                color:"#1d4ed8",
                display:"flex",
                alignItems:"center",
                justifyContent:"center",
                fontSize:30,
                fontWeight:1000,
              }}
            >
              ▶
            </div>

            <h2
              style={{
                margin:"0 0 8px",
                color:"#0f172a",
                fontSize:24,
              }}
            >
              Debes abrir una nueva jornada
            </h2>

            <p
              style={{
                margin:"0 0 18px",
                color:"#475569",
                lineHeight:1.5,
                fontSize:15,
              }}
            >
              No existe una jornada abierta para este operador. Para continuar
              con ventas, abre una nueva jornada.
            </p>

            <div
              style={{
                display:"grid",
                gap:12,
                textAlign:"left",
              }}
            >
              <div>
                <label
                  style={{
                    display:"block",
                    marginBottom:6,
                    color:"#0f172a",
                    fontWeight:800,
                    fontSize:14,
                  }}
                >
                  Ubicación *
                </label>

                <select
                  value={puntoJornadaSeleccionado}
                  onChange={(e) =>
                    setPuntoJornadaSeleccionado(e.target.value)
                  }
                  style={{
                    width:"100%",
                    minHeight:48,
                    border:"1px solid #cbd5e1",
                    borderRadius:10,
                    padding:"10px 12px",
                    fontSize:16,
                    background:"#fff",
                    color:"#0f172a",
                  }}
                >
                  <option value="">
                    {obtenerPuntosJornadaDisponibles(puntosOperacion).length
                      ? "Selecciona ubicación"
                      : "Cargando ubicaciones..."}
                  </option>

                  {obtenerPuntosJornadaDisponibles(puntosOperacion).map(
                    (punto) => (
                      <option key={punto.id} value={punto.id}>
                        {punto.nombre}
                      </option>
                    )
                  )}
                </select>
              </div>

              <div>
                <label
                  style={{
                    display:"block",
                    marginBottom:6,
                    color:"#0f172a",
                    fontWeight:800,
                    fontSize:14,
                  }}
                >
                  Operador
                </label>

                <input
                  type="email"
                  value={operadorJornadaCorreo}
                  readOnly
                  style={{
                    width:"100%",
                    boxSizing:"border-box",
                    minHeight:48,
                    border:"1px solid #cbd5e1",
                    borderRadius:10,
                    padding:"10px 12px",
                    fontSize:15,
                    background:"#f8fafc",
                    color:"#334155",
                  }}
                />
              </div>

              <div>
                <label
                  style={{
                    display:"block",
                    marginBottom:6,
                    color:"#0f172a",
                    fontWeight:800,
                    fontSize:14,
                  }}
                >
                  Contraseña *
                </label>

                <div
                  style={{
                    display:"flex",
                    gap:8,
                    alignItems:"stretch",
                  }}
                >
                  <input
                    type={
                      verPasswordOperadorJornada
                        ? "text"
                        : "password"
                    }
                    value={operadorJornadaPassword}
                    onChange={(e) =>
                      setOperadorJornadaPassword(e.target.value)
                    }
                    placeholder="Contraseña"
                    autoComplete="current-password"
                    style={{
                      flex:1,
                      minWidth:0,
                      minHeight:48,
                      border:"1px solid #cbd5e1",
                      borderRadius:10,
                      padding:"10px 12px",
                      fontSize:16,
                      boxSizing:"border-box",
                    }}
                  />

                  <button
                    type="button"
                    onClick={() =>
                      setVerPasswordOperadorJornada(
                        (actual) => !actual
                      )
                    }
                    style={{
                      minWidth:62,
                      border:"1px solid #cbd5e1",
                      borderRadius:10,
                      background:"#f8fafc",
                      color:"#0f172a",
                      fontWeight:800,
                      padding:"0 10px",
                    }}
                  >
                    {verPasswordOperadorJornada ? "Ocultar" : "Ver"}
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={abrirJornada}
                disabled={
                  cargandoJornada ||
                  !puntoJornadaSeleccionado ||
                  !operadorJornadaPassword
                }
                style={{
                  width:"100%",
                  minHeight:52,
                  border:0,
                  borderRadius:12,
                  background:
                    cargandoJornada ||
                    !puntoJornadaSeleccionado ||
                    !operadorJornadaPassword
                      ? "#94a3b8"
                      : "#2563eb",
                  color:"#fff",
                  fontSize:17,
                  fontWeight:900,
                  padding:"12px 14px",
                  cursor:"pointer",
                }}
              >
                {cargandoJornada
                  ? "Abriendo jornada..."
                  : !puntoJornadaSeleccionado
                  ? "Esperando ubicación..."
                  : !operadorJornadaPassword
                  ? "Ingresa tu contraseña"
                  : "Abrir jornada y continuar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* La apertura de una nueva jornada se realiza desde el login operativo.
          Cuando no existe jornada, el botón anterior lleva directamente
          al operador al acceso ya preparado. */}

      {esPantallaCompacta && (
        <button
          type="button"
          aria-label="Abrir menú"
          onClick={() => setMenuQ2Abierto((actual) => !actual)}
          style={{
            position: "fixed",
            left: 10,
            top: 10,
            zIndex: 200500,
            width: 46,
            height: 46,
            borderRadius: 12,
            border: "1px solid rgba(255,255,255,0.35)",
            background: "#1e3a8a",
            color: "#ffffff",
            fontSize: 25,
            fontWeight: 900,
            boxShadow: "0 6px 18px rgba(15,23,42,0.25)",
            cursor: "pointer",
          }}
        >
          {menuQ2Abierto ? "×" : "☰"}
        </button>
      )}

      {esPantallaCompacta && menuQ2Abierto && (
        <div
          onClick={() => setMenuQ2Abierto(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15,23,42,0.45)",
            zIndex: 200300,
          }}
        />
      )}

      <aside
        style={{
          ...styles.sidebar,
          ...(esPantallaCompacta
            ? {
                position: "fixed",
                top: 0,
                left: 0,
                zIndex: 200400,
                width: "min(82vw, 280px)",
                height: "100dvh",
                minHeight: "100vh",
                padding: "68px 14px 16px",
                overflowY: "auto",
                transform: menuQ2Abierto
                  ? "translateX(0)"
                  : "translateX(-105%)",
                transition: "transform 0.2s ease",
                boxShadow: "12px 0 30px rgba(15,23,42,0.28)",
              }
            : {}),
        }}
      >
        <div>
          <h2 style={styles.logo}>POS NUBE</h2>

          <div style={styles.institucionBadge}>
            <span style={styles.institucionLabel}>Institución</span>
            <strong style={styles.institucionName}>
              {institucionActiva?.nombre || "Sin seleccionar"}
            </strong>
            <span
              style={{
                display: "inline-block",
                marginTop: 8,
                padding: "4px 8px",
                borderRadius: 999,
                background: "rgba(255,255,255,0.15)",
                fontSize: 11,
                fontWeight: 800,
              }}
            >
              {rolActual || "SIN ROL"}
            </span>
          </div>

          <div
  style={{
    display: "flex",
    flexDirection: "column",
    gap: 6,
    marginTop: 16,
  }}
>
  {[
    {
      id: "dashboard",
      icono: "▦",
      texto: "Dashboard",
      activo: vista === "dashboard",
      accion: () => setVista("dashboard"),
    },
    {
      id: "consultar_ventas",
      icono: "▣",
      texto: "Ventas",
      activo:
        vista === "ventas" &&
        vistaVentasInterna === "consultar",
      accion: () => {
        setVista("ventas");
        setVistaVentasInterna("consultar");
      },
    },
    {
      id: "nueva_orden",
      icono: "＋",
      texto: "Nueva Orden",
      activo:
        vista === "ventas" &&
        vistaVentasInterna === "registrar",
      accion: () => {
        abrirNuevaOrdenConsumidorFinal();
      },
    },
    {
      id: "alumnos",
      icono: "◎",
      texto: "Alumnos",
      activo: vista === "alumnos",
      accion: () => setVista("alumnos"),
    },
    {
      id: "padres",
      icono: "♙",
      texto: "Padres",
      activo: vista === "padres",
      accion: () => setVista("padres"),
    },
    {
      id: "profesores",
      icono: "◉",
      texto: "Profesores",
      activo:
        vista === "profesores" ||
        vista === "creditos_profesores",
      accion: () => {
        setVista("profesores");
        setVistaProfesoresInterna("profesores");
      },
    },
    {
      id: "menu_cafeteria",
      icono: "▤",
      texto: "Menú Cafetería",
      activo: vista === "productos",
      accion: () => setVista("productos"),
    },
    {
      id: "stock",
      icono: "▥",
      texto: "Stock",
      activo: vista === "inventario",
      accion: () => setVista("inventario"),
    },
    {
      id: "recargas",
      icono: "$",
      texto: "Recargas",
      activo: vista === "recargas",
      accion: () => setVista("recargas"),
    },
    {
      id: "egresos",
      icono: "−",
      texto: "Egresos diarios",
      activo: vista === "egresos_diarios",
      accion: () => setVista("egresos_diarios"),
    },
    {
      id: "cierre_caja",
      icono: "◫",
      texto: "Cierre de caja",
      activo: vista === "reporte_cierre",
      accion: () => setVista("reporte_cierre"),
    },
    {
      id: "productos_vendidos",
      icono: "▧",
      texto: "Productos vendidos",
      activo: vista === "reporte_productos",
      accion: () => setVista("reporte_productos"),
    },
    {
      id: "productos_dia",
      icono: "◷",
      texto: "Productos por día",
      activo: vista === "reporte_productos_dia",
      accion: () => setVista("reporte_productos_dia"),
    },
    {
      id: "productos_mas_vendidos",
      icono: "★",
      texto: "Productos más vendidos",
      activo: vista === "productos_mas_vendidos",
      accion: () => setVista("productos_mas_vendidos"),
    },
    {
      id: "kardex_productos",
      icono: "↕",
      texto: "Kardex de productos",
      activo: vista === "kardex_productos",
      accion: () => setVista("kardex_productos"),
    },
    {
      id: "productos_forma_pago",
      icono: "▦",
      texto: "Productos por forma de pago",
      activo: vista === "productos_forma_pago",
      accion: () => setVista("productos_forma_pago"),
    },
    {
      id: "galeria_productos",
      icono: "▧",
      texto: "Galería de Productos",
      activo: vista === "galeria_productos",
      visible: ["ADMIN","SUPER_ADMIN"].includes(rolActual),
      accion: () => {
        setVista("galeria_productos");
        Promise.all([
          cargarGaleriaProductos(),
          cargarProductos(),
        ]).catch((error) =>
          console.error("Error cargando Galería de Productos:", error)
        );
      },
    },
    {
      id: "configuracion",
      icono: "⚙",
      texto: "Configuración",
      activo: vista === "configuracion",
      accion: () => setVista("configuracion"),
    },
  ].filter((opcion) => opcion.visible !== false && puedeAccederMenu(opcion.id)).map((opcion) => (
    <button
      key={opcion.id}
      type="button"
      onClick={() => {
        opcion.accion();
        if (esPantallaCompacta) setMenuQ2Abierto(false);
      }}
      style={{
        position: "relative",
        width: "100%",
        display: "flex",
        alignItems: "center",
        gap: 13,
        padding: "13px 14px 13px 16px",
        border: "none",
        borderRadius: 10,
        background: opcion.activo
          ? "rgba(255,255,255,0.96)"
          : "transparent",
        color: opcion.activo ? "#2447a6" : "#ffffff",
        fontSize: 16,
        fontWeight: opcion.activo ? 800 : 600,
        textAlign: "left",
        cursor: "pointer",
        transition:
          "background 0.2s ease, color 0.2s ease, transform 0.2s ease",
        boxShadow: opcion.activo
          ? "0 5px 14px rgba(0,0,0,0.10)"
          : "none",
      }}
      onMouseEnter={(e) => {
        if (!opcion.activo) {
          e.currentTarget.style.background =
            "rgba(255,255,255,0.12)";
          e.currentTarget.style.transform = "translateX(3px)";
        }
      }}
      onMouseLeave={(e) => {
        if (!opcion.activo) {
          e.currentTarget.style.background = "transparent";
          e.currentTarget.style.transform = "translateX(0)";
        }
      }}
    >
      {opcion.activo && (
        <span
          style={{
            position: "absolute",
            left: 0,
            top: 8,
            bottom: 8,
            width: 4,
            borderRadius: "0 6px 6px 0",
            background: "#ff9d3d",
          }}
        />
      )}

      <span
        style={{
          width: 29,
          minWidth: 29,
          height: 29,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 8,
          border: opcion.activo
            ? "1px solid #9eb5ef"
            : "1px solid rgba(255,255,255,0.40)",
          background: opcion.activo
            ? "#eef3ff"
            : "rgba(255,255,255,0.08)",
          color: opcion.activo ? "#2447a6" : "#ffffff",
          fontSize: 17,
          fontWeight: 900,
        }}
      >
        {opcion.icono}
      </span>

      <span>{opcion.texto}</span>
    </button>
  ))}
</div>

</div>

<button onClick={cerrarSesion} style={styles.logoutButton}>
  Cerrar sesión
</button>

</aside>

<main
  style={{
    ...styles.main,
    padding: esPantallaCompacta ? "66px 10px 18px" : styles.main.padding,
    overflowX: "hidden",
  }}
>

{/* ===== BARRA SUPERIOR GLOBAL ===== */}
<div
  style={{
    position: "sticky",
    top: 0,
    zIndex: 100,
    margin: esPantallaCompacta ? "-66px -10px 12px" : "-34px -36px 28px",
    padding: esPantallaCompacta ? "10px 10px 10px 66px" : "14px 36px",
    minHeight: esPantallaCompacta ? 58 : 68,
    background: "#ffffff",
    borderBottom: "1px solid #e5e7eb",
    boxShadow: "0 4px 14px rgba(15, 23, 42, 0.08)",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 20,
    flexWrap: "wrap",
    boxSizing: "border-box",
  }}
>
  <div>
    <div style={{ fontSize: 12, color: "#64748b", fontWeight: 700 }}>
      Institución
    </div>
    <div style={{ fontSize: 21, color: "#111827", fontWeight: 900 }}>
      {institucionActiva?.nombre || "POS NUBE"}
    </div>
  </div>

  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
    <div
      style={{
        width: 42,
        height: 42,
        borderRadius: "50%",
        background: "#1e3a8a",
        color: "#ffffff",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontWeight: 900,
        fontSize: 17,
      }}
    >
      {(usuario?.correo || correo || "U").charAt(0).toUpperCase()}
    </div>

    <div>
      <div style={{ fontSize: 15, color: "#111827", fontWeight: 800 }}>
        {usuario?.correo || correo || "Usuario sin correo"}
      </div>
      <div style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>{usuario?.rol || "Administrador"}</div>
      {jornadaActiva?.punto_nombre&&<div style={{fontSize:11,color:"#0f766e",fontWeight:800,marginTop:3}}>Punto: {jornadaActiva.punto_nombre} · Caja {jornadaActiva.id}</div>}
    </div>
  </div>
</div>

{vista === "dashboard" && (
  <>
    <div style={styles.pageHeader}>
      <div>
        <h1 style={styles.dashboardTitle}>
          Bienvenido a {institucionActiva?.nombre || "POS NUBE"}
        </h1>
        <p style={styles.dashboardSubtitle}>
          Resumen general del sistema
        </p>
      </div>
    </div>

    <div style={styles.grid}>
      <div style={styles.box}>
        <h3>Total ventas</h3>
        <p>{resumen ? resumen.total_ventas : "0"}</p>
      </div>

      <div style={styles.box}>
        <h3>Total general</h3>
        <p>${resumen ? resumen.total_general : "0.00"}</p>
      </div>

      <div style={styles.box}>
        <h3>Total saldo</h3>
        <p>${resumen ? resumen.total_saldo : "0.00"}</p>
      </div>

      <div style={styles.box}>
        <h3>Total efectivo</h3>
        <p>${resumen ? resumen.total_efectivo : "0.00"}</p>
      </div>

      <div style={styles.box}>
        <h3>Total transferencia</h3>
        <p>${resumen ? resumen.total_transferencia : "0.00"}</p>
      </div>
    </div>
  </>
)}

{vista === "reporte_cierre" && (
  <>
    <div style={styles.pageHeader}>
      <div>
        <h1 style={styles.dashboardTitle}>Cierre de caja diario</h1>
        <p style={styles.dashboardSubtitle}>Conteo, diferencias e historial por fecha</p>
      </div>
      <div style={{ display: "flex", gap: 10 }}>
        <button style={styles.refreshButton} onClick={() => { cargarCierres(); cargarVentas(); cargarRecargas(); cargarEgresos(); }}>
          Refrescar
        </button>
        {!(["SUPER_ADMIN","ADMIN"].includes(rolActual)) && (
          <button
            style={styles.button}
            onClick={async () => {
              const cajaPropia = cajasPendientesVisuales.find(
                (fila) =>
                  Number(fila?.usuario_id || fila?.operador_id || 0) ===
                  Number(usuario?.id || 0)
              );

              if (!cajaPropia) {
                alert("No existen movimientos nuevos pendientes de cierre.");
                return;
              }

              await abrirCajaPendienteDesdeListado(cajaPropia);
            }}
          >
            Crear cierre de caja
          </button>
        )}

        {["SUPER_ADMIN","ADMIN"].includes(rolActual) && (
          <input
            type="date"
            value={fechaCierreAdminSeleccionada}
            max={obtenerFechaEcuadorISO()}
            onChange={(e) => setFechaCierreAdminSeleccionada(e.target.value)}
            style={{...styles.input,width:165,minWidth:165,padding:"8px 10px"}}
            title="Fecha que desea cerrar"
            aria-label="Fecha que desea cerrar"
          />
        )}

        {["SUPER_ADMIN","ADMIN"].includes(rolActual) && (
          <button
            type="button"
            style={styles.button}
            onClick={async () => {
              try {
                const fechaObjetivo = normalizarFechaISO(fechaCierreAdminSeleccionada);
                const hoyEcuador = obtenerFechaEcuadorISO();

                if (!fechaObjetivo) {
                  alert("Selecciona una fecha válida en el calendario.");
                  return;
                }

                if (fechaObjetivo > hoyEcuador) {
                  alert("No se puede crear un cierre para una fecha futura.");
                  return;
                }

                const token = localStorage.getItem("token");
                const institucionId = obtenerInstitucionActivaId();

                if (!token || !institucionId) {
                  alert("Sesión o institución no válida.");
                  return;
                }

                const params = new URLSearchParams({
                  institucion_id: String(institucionId),
                  fecha: fechaObjetivo,
                });

                const respuesta = await fetch(
                  `${API_URL}/api/cierres/pendientes?${params.toString()}`,
                  {
                    headers: { Authorization: `Bearer ${token}` },
                    cache: "no-store",
                  }
                );

                const data = await respuesta.json();

                if (!respuesta.ok) {
                  throw new Error(
                    data?.message ||
                    data?.error ||
                    "No se pudieron consultar las cajas pendientes."
                  );
                }

                const cajasDisponibles = Array.isArray(data) ? data : [];

                if (cajasDisponibles.length === 0) {
                  alert(`No existen movimientos pendientes de cierre para ${fechaObjetivo}.`);
                  return;
                }

                if (cajasDisponibles.length === 1) {
                  await abrirCajaPendienteDesdeListado(cajasDisponibles[0]);
                  return;
                }

                const detalleOpciones = cajasDisponibles
                  .map(
                    (caja, indice) =>
                      `${indice + 1}. ${caja.punto_nombre || "PUNTO"} - ${
                        caja.usuario_nombre || caja.usuario_correo || "Operador"
                      }`
                  )
                  .join("\n");

                const opcionIngresada = window.prompt(
                  `Selecciona la caja que deseas cerrar para ${fechaObjetivo}:\n\n${detalleOpciones}\n\nEscribe el número de la opción.`,
                  "1"
                );

                if (opcionIngresada === null) return;

                const indiceSeleccionado = Number(opcionIngresada) - 1;

                if (
                  !Number.isInteger(indiceSeleccionado) ||
                  indiceSeleccionado < 0 ||
                  indiceSeleccionado >= cajasDisponibles.length
                ) {
                  alert("La opción seleccionada no es válida.");
                  return;
                }

                await abrirCajaPendienteDesdeListado(
                  cajasDisponibles[indiceSeleccionado]
                );
              } catch (error) {
                console.error("Error preparando cierre ADMIN por fecha:", error);
                alert(error.message || "No se pudo preparar el cierre de caja.");
              }
            }}
          >
            Crear cierre de caja
          </button>
        )}

        {["SUPER_ADMIN","ADMIN"].includes(rolActual) && (
          <button
            type="button"
            style={styles.outlineButton}
            onClick={verCierreConsolidado}
            disabled={cargandoConsolidado}
          >
            {cargandoConsolidado ? "Calculando..." : "Cierre total del local"}
          </button>
        )}
        {["SUPER_ADMIN","ADMIN"].includes(rolActual) && (
          <button
            type="button"
            style={styles.outlineButton}
            onClick={async () => {
              if (mostrarReporteCierres) {
                setMostrarReporteCierres(false);
                setReporteCierresConsultado(false);
                return;
              }

              setMostrarReporteCierres(true);
              setReporteCierresConsultado(false);
              await cargarPuntosOperacion();
            }}
          >
            Reporte cierres de caja
          </button>
        )}
      </div>
    </div>

    {false && mostrarAbrirJornadaAdmin &&
      ["ENCARGADO_LOCAL","CAJERO"].includes(rolActual) && (
        <div
          style={{
            position:"fixed",
            inset:0,
            zIndex:200700,
            background:"rgba(15,23,42,0.72)",
            display:"flex",
            alignItems:"center",
            justifyContent:"center",
            padding:16,
          }}
          onClick={() => setMostrarAbrirJornadaAdmin(false)}
        >
          <div
            style={{
              width:"min(520px, 100%)",
              maxHeight:"92vh",
              overflowY:"auto",
              background:"#fff",
              borderRadius:18,
              padding:22,
              boxShadow:"0 24px 70px rgba(0,0,0,.4)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{display:"flex",justifyContent:"space-between",gap:12,alignItems:"flex-start"}}>
              <div>
                <h2 style={{margin:"0 0 6px",color:"#0f172a"}}>
                  Abrir nueva jornada
                </h2>
                <p style={{margin:"0 0 18px",color:"#64748b",lineHeight:1.45}}>
                  Selecciona tu ubicación, confirma tu correo e ingresa tu contraseña.
                  Si ya tienes una jornada abierta, se recuperará la misma jornada sin crear otra.
                </p>
              </div>
              <button
                type="button"
                style={styles.closeButton}
                onClick={() => setMostrarAbrirJornadaAdmin(false)}
              >
                ×
              </button>
            </div>

            <label style={styles.label}>Ubicación *</label>
            <select
              value={puntoJornadaSeleccionado}
              onChange={(e) => setPuntoJornadaSeleccionado(e.target.value)}
              style={styles.input}
            >
              <option value="">
                {obtenerPuntosJornadaDisponibles(puntosOperacion).length
                  ? "Selecciona ubicación"
                  : "Cargando ubicaciones..."}
              </option>
              {obtenerPuntosJornadaDisponibles(puntosOperacion).map((punto) => (
                <option key={punto.id} value={punto.id}>
                  {punto.nombre}
                </option>
              ))}
            </select>

            <label style={styles.label}>Correo del operador *</label>
            <input
              type="email"
              value={operadorJornadaCorreo}
              onChange={(e) => setOperadorJornadaCorreo(e.target.value)}
              style={styles.input}
              placeholder="operador@correo.com"
              autoComplete="username"
              readOnly={["ENCARGADO_LOCAL","CAJERO"].includes(rolActual)}
            />

            <label style={styles.label}>Contraseña del operador *</label>
            <div style={styles.passwordWrap}>
              <input
                type={verPasswordOperadorJornada ? "text" : "password"}
                value={operadorJornadaPassword}
                onChange={(e) => setOperadorJornadaPassword(e.target.value)}
                style={styles.passwordInput}
                placeholder="Contraseña"
                autoComplete="current-password"
              />
              <button
                type="button"
                style={styles.eyeButton}
                onClick={() => setVerPasswordOperadorJornada((actual) => !actual)}
              >
                {verPasswordOperadorJornada ? "Ocultar" : "Ver"}
              </button>
            </div>

            <div style={{display:"flex",gap:10,marginTop:18,flexWrap:"wrap"}}>
              <button
                type="button"
                style={{
                  ...styles.button,
                  flex:1,
                  minWidth:190,
                  background:"#16a34a",
                  borderColor:"#16a34a",
                }}
                onClick={abrirJornada}
                disabled={
                  cargandoJornada ||
                  !puntoJornadaSeleccionado
                }
              >
                {cargandoJornada
                  ? "Abriendo jornada..."
                  : !puntoJornadaSeleccionado
                  ? "Esperando ubicación..."
                  : "Abrir jornada y entrar"}
              </button>

              <button
                type="button"
                style={{...styles.outlineButton,flex:1,minWidth:130}}
                onClick={() => setMostrarAbrirJornadaAdmin(false)}
                disabled={cargandoJornada}
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

        {mostrarReporteCierres && ["SUPER_ADMIN","ADMIN"].includes(rolActual) && (
      <>
        <div style={{ height: 20 }} />
        <div style={styles.box}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,flexWrap:"wrap",marginBottom:16}}>
            <div>
              <h3 style={{margin:0}}>Reporte de cierres de caja</h3>
              <p style={{margin:"6px 0 0",color:"#64748b"}}>
                Selecciona el rango de fechas y la ubicación, luego pulsa Consultar.
              </p>
            </div>

            <div style={{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"}}>
              {reporteCierresConsultado && (
                <button
                  type="button"
                  style={styles.exportButton}
                  onClick={exportarReporteCierresExcel}
                  disabled={cargandoCierres || cierresCaja.length === 0}
                >
                  Exportar Excel
                </button>
              )}

              <button
                type="button"
                style={styles.outlineButton}
                onClick={() => {
                  setMostrarReporteCierres(false);
                  setReporteCierresConsultado(false);
                }}
              >
                Ocultar reporte
              </button>
            </div>
          </div>

          <div style={styles.filtersGridPaymon}>
            <div style={styles.filterField}>
              <label style={styles.filterLabelTop}>Fecha inicial</label>
              <input
                type="date"
                value={cierreCajaFiltros.fecha_inicio}
                onChange={(e)=>
                  setCierreCajaFiltros({
                    ...cierreCajaFiltros,
                    fecha_inicio:e.target.value,
                  })
                }
                style={styles.input}
              />
            </div>

            <div style={styles.filterField}>
              <label style={styles.filterLabelTop}>Fecha final</label>
              <input
                type="date"
                value={cierreCajaFiltros.fecha_fin}
                min={cierreCajaFiltros.fecha_inicio || undefined}
                onChange={(e)=>
                  setCierreCajaFiltros({
                    ...cierreCajaFiltros,
                    fecha_fin:e.target.value,
                  })
                }
                style={styles.input}
              />
            </div>

            <div style={styles.filterField}>
              <label style={styles.filterLabelTop}>Ubicación</label>
              <select
                value={cierreCajaFiltros.punto_id}
                onChange={(e)=>
                  setCierreCajaFiltros({
                    ...cierreCajaFiltros,
                    punto_id:e.target.value,
                  })
                }
                style={styles.input}
              >
                <option value="">Todas las ubicaciones</option>
                {puntosOperacion.map((p)=>(
                  <option key={p.id} value={p.id}>
                    {p.nombre || "PRINCIPAL"}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div style={styles.filterButtons}>
            <button
              type="button"
              style={styles.button}
              onClick={async () => {
                if (
                  cierreCajaFiltros.fecha_inicio &&
                  cierreCajaFiltros.fecha_fin &&
                  cierreCajaFiltros.fecha_fin < cierreCajaFiltros.fecha_inicio
                ) {
                  alert("La fecha final no puede ser anterior a la fecha inicial.");
                  return;
                }

                await cargarCierres();
                setReporteCierresConsultado(true);
              }}
            >
              Consultar
            </button>

            <button
              type="button"
              style={styles.outlineButton}
              onClick={() => {
                limpiarFiltrosCierreCaja();
                setReporteCierresConsultado(false);
              }}
            >
              Borrar filtros
            </button>
          </div>

          {reporteCierresConsultado && (
            <>
              <div style={{height:18}} />

              <div style={styles.tableWrap}>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      <th style={styles.th}>Código cierre</th>
                      <th style={styles.th}>Fecha</th>
                      <th style={styles.th}>Ubicación</th>
                      <th style={styles.th}>Referencia</th>
                      <th style={styles.th}>Operador</th>
                      <th style={styles.th}>Hora apertura</th>
                      <th style={styles.th}>Hora cierre</th>
                      <th style={styles.th}>Subtotal recargas</th>
                      <th style={styles.th}>Subtotal ventas</th>
                      <th style={styles.th}>Subtotal egresos</th>
                      <th style={styles.th}>Efectivo esperado</th>
                      <th style={styles.th}>Efectivo contado</th>
                      <th style={styles.th}>Diferencia</th>
                      <th style={styles.th}>GRAN TOTAL</th>
                      <th style={styles.th}>Acción</th>
                    </tr>
                  </thead>

                  <tbody>
                    {cargandoCierres ? (
                      <tr>
                        <td colSpan={15} style={styles.td}>
                          Generando reporte...
                        </td>
                      </tr>
                    ) : cierresCaja.length===0 ? (
                      <tr>
                        <td colSpan={15} style={styles.td}>
                          No existen cierres para los filtros seleccionados.
                        </td>
                      </tr>
                    ) : cierresCaja.map((c)=>(
                      <tr key={`reporte-${c.id}`}>
                        <td style={{...styles.td,fontWeight:900,whiteSpace:"nowrap"}}>
                          {obtenerCodigoCierre(c)}
                        </td>
                        <td style={styles.td}>{formatearSoloFecha(c.fecha)}</td>
                        <td style={{...styles.td,fontWeight:800}}>
                          {c.punto_nombre || "HISTÓRICO"}
                        </td>
                        <td style={styles.td}>
                          {c.jornada_id ? `#${c.jornada_id}` : "-"}
                        </td>
                        <td style={styles.td}>
                          {c.usuario_nombre || c.usuario_correo || "Sistema"}
                        </td>
                        <td style={styles.td}>{c.periodo_desde_ecuador || "-"}</td>
                        <td style={styles.td}>{c.periodo_hasta_ecuador || "-"}</td>
                        <td style={styles.td}>
                          {formatearMoneda(subtotalRecargasCierre(c))}
                        </td>
                        <td style={styles.td}>
                          {formatearMoneda(subtotalVentasCierre(c))}
                        </td>
                        <td style={styles.td}>
                          {formatearMoneda(subtotalEgresosCierre(c))}
                        </td>
                        <td style={styles.td}>
                          {formatearMoneda(efectivoEsperadoCierre(c))}
                        </td>
                        <td style={styles.td}>
                          {formatearMoneda(c.efectivo_contado)}
                        </td>
                        <td
                          style={{
                            ...styles.td,
                            fontWeight:900,
                            color:
                              Number(c.diferencia_general||0)<0
                                ? "#dc2626"
                                : "#b45309",
                          }}
                        >
                          {formatearMoneda(c.diferencia_general)}
                        </td>
                        <td style={{...styles.td,fontWeight:900}}>
                          {formatearMoneda(granTotalCierre(c))}
                        </td>
                        <td style={styles.td}>
                          <button
                            style={styles.editIconButton}
                            onClick={()=>verCierre(c)}
                          >
                            Ver
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </>
    )}

    <div style={{ height: 20 }} />
    <div style={styles.box}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16, gap:10, flexWrap:"wrap" }}>
        <h3 style={{ margin:0 }}>Historial de cierres</h3>
        <div style={{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"}}>
          <span>{cierresCaja.length} registro(s)</span>
          {["SUPER_ADMIN","ADMIN"].includes(rolActual) && (
            <>
              <button
                type="button"
                style={styles.outlineButton}
                disabled={eliminandoPruebas || cierresCaja.length === 0}
                onClick={() =>
                  setCierresSeleccionadosBorrar(
                    cierresSeleccionadosBorrar.length === cierresCaja.length
                      ? []
                      : cierresCaja.map((c) => Number(c.id))
                  )
                }
              >
                {cierresSeleccionadosBorrar.length === cierresCaja.length && cierresCaja.length > 0
                  ? "Quitar selección"
                  : "Seleccionar todos"}
              </button>
              <button
                type="button"
                style={{...styles.deleteIconButton,padding:"7px 9px",minWidth:40,fontSize:16,lineHeight:1}}
                disabled={eliminandoPruebas || cierresSeleccionadosBorrar.length === 0}
                onClick={eliminarCierresSeleccionados}
                title={`Eliminar ${cierresSeleccionadosBorrar.length} cierre(s) seleccionado(s)`}
                aria-label="Eliminar cierres seleccionados"
              >
                🗑️ {cierresSeleccionadosBorrar.length}
              </button>
            </>
          )}
        </div>
      </div>
      {!["SUPER_ADMIN","ADMIN"].includes(rolActual) && (
        <div style={{marginBottom:14}}>
          <div style={{fontWeight:1000,fontSize:18,marginBottom:8}}>
            Cajas pendientes de cierre
          </div>
          <div style={{fontSize:13,color:"#475569",marginBottom:10}}>
            Una caja aparece aquí únicamente cuando existen movimientos reales pendientes desde su último cierre.
          </div>

          {cajasPendientesVisuales.length === 0 ? (
            <div style={{padding:"12px",border:"1px solid #cbd5e1",borderRadius:10,background:"#f8fafc",color:"#475569"}}>
              No hay movimientos pendientes de cierre en este momento.
            </div>
          ) : (
            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(240px,1fr))",gap:10}}>
              {cajasPendientesVisuales.map((caja) => (
                <div
                  key={`caja-pendiente-${caja.id}`}
                  style={{
                    border:"2px solid #ef4444",
                    borderRadius:12,
                    padding:"12px",
                    background:"#fee2e2",
                    color:"#991b1b",
                  }}
                >
                  <div style={{fontWeight:1000,fontSize:17}}>
                    ⚠ CAJA PENDIENTE DE CIERRE
                  </div>
                  <div style={{fontSize:14,fontWeight:1000,marginTop:6}}>
                    {caja.punto_nombre || "PUNTO"}
                  </div>
                  <div style={{fontSize:13,lineHeight:1.5,marginTop:4}}>
                    Operador: {caja.usuario_nombre || caja.usuario_correo || "Operador"}
                    {" · "}Fecha: {formatearSoloFecha(
                      caja.fecha_operativa_texto ||
                      caja.fecha_operativa ||
                      obtenerFechaEcuadorISO()
                    )}
                  </div>
                  <button
                    type="button"
                    style={{
                      ...styles.button,
                      width:"100%",
                      marginTop:10,
                      background:"#dc2626",
                      borderColor:"#dc2626",
                      color:"#fff",
                    }}
                    onClick={() => abrirCajaPendienteDesdeListado(caja)}
                  >
                    Crear cierre de caja
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div style={styles.tableWrap}>
        <table style={styles.table}>
          <thead><tr>
            {["SUPER_ADMIN","ADMIN"].includes(rolActual) && (
              <th style={styles.th}>Seleccionar</th>
            )}
            <th style={styles.th}>Código cierre</th>
            <th style={styles.th}>Fecha</th>
            <th style={styles.th}>Ubicación</th>
            <th style={styles.th}>Jornada</th>
            <th style={styles.th}>Operador</th>
            <th style={styles.th}>Subtotal recargas</th>
            <th style={styles.th}>Subtotal ventas</th>
            <th style={styles.th}>Subtotal egresos</th>
            <th style={styles.th}>Efectivo esperado</th>
            <th style={styles.th}>Efectivo contado</th>
            <th style={styles.th}>Diferencia</th>
            <th style={styles.th}>GRAN TOTAL</th>
            <th style={styles.th}>Observación</th>
            <th style={styles.th}>Acciones</th>
          </tr></thead>
          <tbody>
            {cargandoCierres ? (
              <tr><td colSpan={14} style={styles.td}>Cargando cierres...</td></tr>
            ) : cierresCaja.length===0 ? (
              <tr><td colSpan={14} style={styles.td}>No hay cierres registrados.</td></tr>
            ) : cierresCaja.map((c)=><tr key={c.id}>
              {["SUPER_ADMIN","ADMIN"].includes(rolActual) && (
                <td style={styles.td}>
                  <input
                    type="checkbox"
                    checked={cierresSeleccionadosBorrar.includes(Number(c.id))}
                    onChange={(e) =>
                      alternarSeleccionId(setCierresSeleccionadosBorrar, c.id, e.target.checked)
                    }
                    aria-label={`Seleccionar cierre ${c.id}`}
                  />
                </td>
              )}
              <td style={{...styles.td,fontWeight:900,whiteSpace:"nowrap"}}>{obtenerCodigoCierre(c)}</td>
              <td style={styles.td}>{formatearSoloFecha(c.fecha)}</td>
              <td style={{...styles.td,fontWeight:800}}>{c.punto_nombre || "HISTÓRICO"}</td>
              <td style={styles.td}>{c.jornada_id ? `#${c.jornada_id}` : "-"}</td>
              <td style={styles.td}>{c.usuario_nombre || c.usuario_correo || "Sistema"}</td>
              <td style={styles.td}>{formatearMoneda(subtotalRecargasCierre(c))}</td>
              <td style={styles.td}>{formatearMoneda(subtotalVentasCierre(c))}</td>
              <td style={styles.td}>{formatearMoneda(subtotalEgresosCierre(c))}</td>
              <td style={styles.td}>{formatearMoneda(efectivoEsperadoCierre(c))}</td>
              <td style={styles.td}>{formatearMoneda(c.efectivo_contado)}</td>
              <td style={{...styles.td,fontWeight:900,color:Number(c.diferencia_general||0)<0?"#dc2626":"#b45309"}}>{formatearMoneda(c.diferencia_general)}</td>
              <td style={{...styles.td,fontWeight:900}}>{formatearMoneda(granTotalCierre(c))}</td>
              <td style={styles.td}>{c.observacion_automatica || c.observacion || "-"}</td>
              <td style={styles.td}><div style={{display:"flex",gap:8}}>
                <button style={styles.editIconButton} onClick={()=>verCierre(c)}>Ver</button>
                {["SUPER_ADMIN","ADMIN"].includes(rolActual) && (
                  <button style={{...styles.deleteIconButton,padding:"6px 8px",fontSize:16,lineHeight:1}} onClick={()=>eliminarCierre(c)} title="Eliminar cierre" aria-label="Eliminar cierre">🗑️</button>
                )}
              </div></td>
            </tr>)}
          </tbody>
        </table>
      </div>
    </div>



    {["SUPER_ADMIN","ADMIN"].includes(rolActual) && (
      <>
        <div style={{ height: 20 }} />
        <div style={styles.box}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,flexWrap:"wrap",marginBottom:14}}>
            <div>
              <h3 style={{margin:0}}>Administración de jornadas de prueba</h3>
              <p style={{margin:"6px 0 0",color:"#64748b"}}>
                Puedes marcar una por una o seleccionar todas. Una jornada solo se elimina si ya no tiene cierre ni ventas asociadas.
              </p>
            </div>
            <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
              <button
                type="button"
                style={styles.outlineButton}
                disabled={eliminandoPruebas || jornadasHistorial.length === 0}
                onClick={() =>
                  setJornadasSeleccionadasBorrar(
                    jornadasSeleccionadasBorrar.length === jornadasHistorial.length
                      ? []
                      : jornadasHistorial.map((j) => Number(j.id))
                  )
                }
              >
                {jornadasSeleccionadasBorrar.length === jornadasHistorial.length && jornadasHistorial.length > 0
                  ? "Quitar selección"
                  : "Seleccionar todas"}
              </button>
              <button
                type="button"
                style={{...styles.deleteIconButton,padding:"7px 9px",minWidth:40,fontSize:16,lineHeight:1}}
                disabled={eliminandoPruebas || jornadasSeleccionadasBorrar.length === 0}
                onClick={eliminarJornadasSeleccionadas}
                title={`Eliminar ${jornadasSeleccionadasBorrar.length} jornada(s) seleccionada(s)`}
                aria-label="Eliminar jornadas seleccionadas"
              >
                🗑️ {jornadasSeleccionadasBorrar.length}
              </button>
            </div>
          </div>

          <div style={styles.tableWrap}>
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>Seleccionar</th>
                  <th style={styles.th}>Jornada</th>
                  <th style={styles.th}>Fecha</th>
                  <th style={styles.th}>Ubicación</th>
                  <th style={styles.th}>Operador</th>
                  <th style={styles.th}>Estado</th>
                  <th style={styles.th}>Apertura</th>
                  <th style={styles.th}>Cierre</th>
                </tr>
              </thead>
              <tbody>
                {jornadasHistorial.length === 0 ? (
                  <tr><td colSpan={8} style={styles.td}>No hay jornadas registradas.</td></tr>
                ) : jornadasHistorial.map((j) => (
                  <tr key={`jornada-admin-${j.id}`}>
                    <td style={styles.td}>
                      <input
                        type="checkbox"
                        checked={jornadasSeleccionadasBorrar.includes(Number(j.id))}
                        onChange={(e) =>
                          alternarSeleccionId(setJornadasSeleccionadasBorrar, j.id, e.target.checked)
                        }
                        aria-label={`Seleccionar referencia ${j.id}`}
                      />
                    </td>
                    <td style={{...styles.td,fontWeight:900}}>#{j.id}</td>
                    <td style={styles.td}>{formatearSoloFecha(j.fecha_operativa)}</td>
                    <td style={styles.td}>{j.punto_nombre || "PUNTO"}</td>
                    <td style={styles.td}>{j.usuario_nombre || j.usuario_correo || "Operador"}</td>
                    <td style={styles.td}>{j.estado || "-"}</td>
                    <td style={styles.td}>{formatearFechaHora(j.abierta_at)}</td>
                    <td style={styles.td}>{formatearFechaHora(j.cerrada_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </>
    )}

    {mostrarSeleccionCajaAdminCierre && ["SUPER_ADMIN","ADMIN"].includes(rolActual) && createPortal((
      <div
        style={{
          position:"fixed",
          inset:0,
          zIndex:99998,
          background:"rgba(15,23,42,.68)",
          display:"flex",
          alignItems:"center",
          justifyContent:"center",
          padding:14,
        }}
        onClick={() => setMostrarSeleccionCajaAdminCierre(false)}
      >
        <div
          style={{
            width:"min(760px, 96vw)",
            maxHeight:"90vh",
            overflowY:"auto",
            background:"#fff",
            borderRadius:16,
            padding:20,
            boxShadow:"0 24px 70px rgba(0,0,0,.35)",
          }}
          onClick={(evento) => evento.stopPropagation()}
        >
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:12,flexWrap:"wrap"}}>
            <div>
              <h2 style={{margin:0}}>Crear cierre de caja</h2>
              <p style={{margin:"7px 0 0",color:"#64748b",lineHeight:1.45}}>
                Selecciona la caja real que deseas cerrar. El cierre se calcula por operador + punto + período y no crea una jornada para el administrador.
              </p>
            </div>
            <button
              type="button"
              style={styles.outlineButton}
              onClick={() => setMostrarSeleccionCajaAdminCierre(false)}
            >
              Cerrar
            </button>
          </div>

          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(240px,1fr))",gap:12,marginTop:18}}>
            {cajasPendientesVisuales.map((caja) => (
              <div
                key={`selector-cierre-admin-${caja.id}`}
                style={{
                  border:"1px solid #cbd5e1",
                  borderRadius:12,
                  padding:14,
                  background:"#f8fafc",
                }}
              >
                <div style={{fontWeight:1000,fontSize:16,color:"#0f172a"}}>
                  {caja.punto_nombre || "PUNTO"}
                </div>
                <div style={{fontSize:14,color:"#334155",marginTop:6,lineHeight:1.45}}>
                  <strong>Operador:</strong>{" "}
                  {caja.usuario_nombre || caja.usuario_correo || "Operador"}
                </div>
                <div style={{fontSize:13,color:"#64748b",marginTop:4}}>
                  Fecha: {formatearSoloFecha(
                    caja.fecha_operativa_texto ||
                    caja.fecha_operativa ||
                    obtenerFechaEcuadorISO()
                  )}
                </div>
                <button
                  type="button"
                  style={{...styles.button,width:"100%",marginTop:12}}
                  onClick={() => abrirCajaPendienteDesdeListado(caja)}
                >
                  Crear cierre de esta caja
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>,
      document.body
    ))}

    {mostrarCrearCierre && createPortal((
      <div style={{ position:"fixed", top:0, left:0, right:0, bottom:0, width:"100vw", height:"100dvh", minHeight:"100vh", background:"rgba(15,23,42,.65)", zIndex:99999, padding:"8px", boxSizing:"border-box", overflow:"hidden", display:"flex", alignItems:"stretch", justifyContent:"center" }}>
        <div style={{ width:"100%", maxWidth:900, minWidth:0, height:"calc(100dvh - 16px)", maxHeight:"calc(100dvh - 16px)", margin:"0 auto", background:"white", borderRadius:14, boxSizing:"border-box", overflow:"hidden", display:"flex", flexDirection:"column" }}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,flexWrap:"wrap",padding:"14px",borderBottom:"1px solid #e5e7eb",flex:"0 0 auto",background:"#fff",position:"relative",zIndex:2}}>
            <div>
              <h2 style={{margin:"0",fontSize:"clamp(22px,4vw,32px)"}}>
                Nuevo cierre de caja
              </h2>
              <div style={{marginTop:6,color:"#475569",fontWeight:800,fontSize:13}}>
                Calculado con movimientos reales desde el último cierre de esta caja.
              </div>
            </div>

            <button
              style={{...styles.outlineButton,flexShrink:0}}
              onClick={()=>setMostrarCrearCierre(false)}
            >
              Cerrar
            </button>
          </div>
          <div style={{flex:"1 1 auto",minHeight:0,overflowY:"auto",overflowX:"hidden",WebkitOverflowScrolling:"touch",touchAction:"pan-y",overscrollBehaviorY:"contain",padding:"14px",boxSizing:"border-box"}}>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,220px),1fr))",gap:16,marginTop:18,width:"100%",minWidth:0}}>
            <div style={styles.filterField}>
              <label style={styles.label}>Fecha de cierre</label>
              <input
                type="date"
                style={{
                  ...styles.input,
                  background:
                    estadoOperativoCaja?.estado_operativo === "CIERRE_PENDIENTE"
                      ? "#f1f5f9"
                      : undefined,
                }}
                value={cierreForm.fecha}
                disabled={estadoOperativoCaja?.estado_operativo === "CIERRE_PENDIENTE"}
                onChange={async(e)=>{
                  const fecha=e.target.value;
                  setCierreForm({...cierreForm,fecha});
                  await cargarResumenCierre(fecha);
                }}
              />
              {estadoOperativoCaja?.estado_operativo === "CIERRE_PENDIENTE" && (
                <small style={{display:"block",marginTop:6,color:"#b45309",fontWeight:800}}>
                  Fecha del cierre pendiente.
                </small>
              )}
            </div>
            <div style={styles.filterField}>
              <label style={styles.label}>Operador</label>
              <input
                style={styles.input}
                value={
                  jornadaCierreSeleccionada?.usuario_nombre ||
                  jornadaCierreSeleccionada?.usuario_correo ||
                  resumenCierreServidor?.operador_nombre ||
                  usuario?.nombre ||
                  usuario?.correo ||
                  "Operador"
                }
                readOnly
              />
            </div>
            <div style={styles.filterField}>
              <label style={styles.label}>Ubicación</label>
              <input
                style={{...styles.input,fontWeight:900}}
                value={
                  jornadaCierreSeleccionada?.punto_nombre ||
                  resumenCierreServidor?.punto_nombre ||
                  localNuevaOrden ||
                  "PUNTO"
                }
                readOnly
              />
            </div>
            <div style={styles.filterField}>
              <label style={styles.label}>Tipo de cierre</label>
              <input
                style={styles.input}
                value="Caja por operador y punto"
                readOnly
              />
            </div>
            <div style={styles.filterFieldWide}>
              <label style={styles.label}>Negocio</label>
              <input
                style={{ ...styles.input, fontWeight: 800, background: "#f8fafc" }}
                value="POS NUBE"
                readOnly
                tabIndex={-1}
              />
            </div>
          </div>
          <h3 style={{marginTop:24}}>Total de dinero: {formatearMoneda(totalEfectivoContado)}</h3>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,280px),1fr))",gap:"clamp(14px,2vw,24px)",width:"100%",minWidth:0}}>
            <div>
              <h2 style={{ textAlign: "center" }}>Billetes</h2>
              {[
                ["billete_1", 1],
                ["billete_2", 2],
                ["billete_5", 5],
                ["billete_10", 10],
                ["billete_20", 20],
                ["billete_50", 50],
                ["billete_100", 100],
              ].map(([clave, valor]) => (
                <div key={clave} style={{ marginBottom: 10 }}>
                  <label>
                    BILLETE DE {Number(valor).toFixed(2)}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    placeholder="0"
                    autoComplete="off"
                    style={styles.input}
                    value={
                      cierreForm.denominaciones[clave] ?? ""
                    }
                    onFocus={(evento) =>
                      evento.currentTarget.select()
                    }
                    onClick={(evento) =>
                      evento.currentTarget.select()
                    }
                    onChange={(evento) => {
                      const cantidad = evento.target.value
                        .replace(/[^0-9]/g, "")
                        .replace(/^0+(?=\d)/, "");

                      setCierreForm((actual) => ({
                        ...actual,
                        denominaciones: {
                          ...actual.denominaciones,
                          [clave]: cantidad,
                        },
                      }));
                    }}
                  />
                </div>
              ))}
            </div>
            <div>
              <h2 style={{ textAlign: "center" }}>Monedas</h2>
              {[
                ["moneda_001", 0.01],
                ["moneda_005", 0.05],
                ["moneda_010", 0.1],
                ["moneda_025", 0.25],
                ["moneda_050", 0.5],
                ["moneda_1", 1],
              ].map(([clave, valor]) => (
                <div key={clave} style={{ marginBottom: 10 }}>
                  <label>
                    MONEDA DE {Number(valor).toFixed(2)}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    placeholder="0"
                    autoComplete="off"
                    style={styles.input}
                    value={
                      cierreForm.denominaciones[clave] ?? ""
                    }
                    onFocus={(evento) =>
                      evento.currentTarget.select()
                    }
                    onClick={(evento) =>
                      evento.currentTarget.select()
                    }
                    onChange={(evento) => {
                      const cantidad = evento.target.value
                        .replace(/[^0-9]/g, "")
                        .replace(/^0+(?=\d)/, "");

                      setCierreForm((actual) => ({
                        ...actual,
                        denominaciones: {
                          ...actual.denominaciones,
                          [clave]: cantidad,
                        },
                      }));
                    }}
                  />
                </div>
              ))}
            </div>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,240px),1fr))",gap:"clamp(14px,2vw,20px)",marginTop:24,width:"100%",minWidth:0}}>
            <div><h2>Tarjeta crédito/débito</h2><label>Tarjetas (suma de pagos)</label><input type="number" step="0.01" style={styles.input} value={cierreForm.tarjeta_manual} onChange={(e)=>setCierreForm({...cierreForm,tarjeta_manual:e.target.value})}/></div>
            <div><h2>Transferencia</h2><label>Transferencias (suma de comprobantes)</label><input type="number" step="0.01" style={styles.input} value={cierreForm.transferencia_manual} onChange={(e)=>setCierreForm({...cierreForm,transferencia_manual:e.target.value})}/></div>
          </div>
          {resumenCierreServidor && (
            <div style={{ ...styles.box, marginTop: 24 }}>
              <h3>Resumen esperado del sistema</h3>
              <div style={{
                display:"grid",
                gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",
                gap:10,
                marginBottom:14
              }}>
                <div style={{padding:10,border:"1px solid #dbeafe",borderRadius:10}}>
                  <strong>Ubicación</strong>
                  <div>{resumenCierreServidor.punto_nombre || jornadaCierreSeleccionada?.punto_nombre || "-"}</div>
                </div>
                <div style={{padding:10,border:"1px solid #dbeafe",borderRadius:10}}>
                  <strong>Operador</strong>
                  <div>{resumenCierreServidor.operador_nombre || jornadaCierreSeleccionada?.usuario_nombre || jornadaCierreSeleccionada?.usuario_correo || "-"}</div>
                </div>
                <div style={{padding:10,border:"1px solid #dbeafe",borderRadius:10}}>
                  <strong>Tipo de cierre</strong>
                  <div>Caja por operador y punto</div>
                </div>
              </div>
              <div
                style={{
                  padding: "10px 12px",
                  marginBottom: 14,
                  background: "#eef6ff",
                  border: "1px solid #bfdbfe",
                  borderRadius: 10,
                }}
              >
                <strong>Período que se cerrará:</strong>
                <div style={{ marginTop: 5 }}>
                  {resumenCierreServidor.periodo_desde_ecuador || "Inicio"}{" "}
                  →{" "}
                  {resumenCierreServidor.periodo_hasta_ecuador || "Ahora"}
                </div>
                <small style={{ color: "#64748b" }}>
                  Incluye todos los movimientos realizados después del último
                  cierre hasta este momento.
                </small>
              </div>
              {["ADMIN", "SUPER_ADMIN"].includes(rolActual) && resumenCierreServidor.control_stock && (
                <div style={{marginTop:18}}>
                  <h3 style={{margin:"0 0 10px"}}>Control de stock del punto</h3>

                  <div
                    style={{
                      display:"grid",
                      gridTemplateColumns:"repeat(auto-fit,minmax(170px,1fr))",
                      gap:10,
                      marginBottom:12,
                    }}
                  >
                    <div style={{padding:10,border:"1px solid #bfdbfe",borderRadius:10,background:"#eff6ff"}}>
                      <strong>Stock disponible valorizado</strong>
                      <div style={{fontSize:20,fontWeight:900,marginTop:4}}>
                        {formatearMoneda(resumenCierreServidor.control_stock.valor_disponible)}
                      </div>
                    </div>

                    <div style={{padding:10,border:"1px solid #bbf7d0",borderRadius:10,background:"#f0fdf4"}}>
                      <strong>Vendido según stock</strong>
                      <div style={{fontSize:20,fontWeight:900,marginTop:4}}>
                        {formatearMoneda(resumenCierreServidor.control_stock.valor_vendido)}
                      </div>
                    </div>

                    <div style={{padding:10,border:"1px solid #fed7aa",borderRadius:10,background:"#fff7ed"}}>
                      <strong>Salidas no venta</strong>
                      <div style={{fontSize:20,fontWeight:900,marginTop:4}}>
                        {formatearMoneda(resumenCierreServidor.control_stock.valor_salidas_no_venta)}
                      </div>
                    </div>

                    <div style={{padding:10,border:"2px solid #f59e0b",borderRadius:10,background:"#fffbeb"}}>
                      <strong>Stock no vendido esperado</strong>
                      <div style={{fontSize:20,fontWeight:900,marginTop:4}}>
                        {formatearMoneda(resumenCierreServidor.control_stock.valor_final_esperado)}
                      </div>
                    </div>
                  </div>

                  <div
                    style={{
                      padding:"10px 12px",
                      background:"#fff7ed",
                      border:"1px solid #fdba74",
                      borderRadius:10,
                      marginBottom:12,
                      fontSize:13,
                    }}
                  >
                    Este valor es lo que debe quedar físicamente en el punto según
                    entradas, transferencias, ventas, bajas y cortesías registradas.
                    Si físicamente hay menos producto que lo indicado aquí, existe
                    un faltante de inventario que no está respaldado por una venta
                    o movimiento registrado.
                  </div>

                  <div style={{...styles.tableWrap,maxHeight:300,overflowY:"auto"}}>
                    <table style={{...styles.table,minWidth:980}}>
                      <thead>
                        <tr>
                          <th style={styles.th}>Producto</th>
                          <th style={styles.th}>Inicio</th>
                          <th style={styles.th}>Ingresos</th>
                          <th style={styles.th}>Recibido</th>
                          <th style={styles.th}>Vendido</th>
                          <th style={styles.th}>Devuelto / transferido</th>
                          <th style={styles.th}>Baja</th>
                          <th style={styles.th}>Cortesía</th>
                          <th style={styles.th}>Stock esperado</th>
                          <th style={styles.th}>Valor esperado</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(resumenCierreServidor.control_stock.detalle || []).length === 0 ? (
                          <tr>
                            <td colSpan={10} style={styles.td}>
                              No hay stock ni movimientos de inventario para este punto.
                            </td>
                          </tr>
                        ) : (
                          (resumenCierreServidor.control_stock.detalle || []).map((fila)=>(
                            <tr key={`stock-cierre-${fila.producto_id}`}>
                              <td style={styles.td}><strong>{fila.producto}</strong></td>
                              <td style={styles.td}>{Number(fila.stock_inicial || 0)}</td>
                              <td style={styles.td}>{Number(fila.ingresos || 0)}</td>
                              <td style={styles.td}>{Number(fila.transferencias_entrada || 0)}</td>
                              <td style={styles.td}>{Number(fila.vendidos || 0)}</td>
                              <td style={styles.td}>{Number(fila.transferencias_salida || 0)}</td>
                              <td style={styles.td}>{Number(fila.bajas || 0)}</td>
                              <td style={styles.td}>{Number(fila.cortesias || 0)}</td>
                              <td style={{...styles.td,fontWeight:900}}>
                                {Number(fila.stock_final_esperado || 0)}
                              </td>
                              <td style={{...styles.td,fontWeight:900}}>
                                {formatearMoneda(fila.valor_final_esperado)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* El resumen previo se deja intencionalmente compacto. */}
              {/* Los valores económicos se muestran después de guardar el cierre. */}
              {/* Ubicación y operador permanecen visibles arriba. */}
              {/* El período exacto permanece visible para confirmar el corte. */}
              {/* Detalle de ventas/recargas/egresos: disponible en cierre guardado. */}
              {/* Evita saturar la pantalla de conteo en PC e iMin. */}
            </div>
          )}
          <div style={{marginTop:20}}><label>Observación</label><input style={styles.input} value={cierreForm.observacion} onChange={(e)=>setCierreForm({...cierreForm,observacion:e.target.value})}/></div>
          <button
            type="button"
            style={{ ...styles.button, marginTop: 20 }}
            onClick={guardarCierre}
            disabled={guardandoCierre}
          >
            {guardandoCierre
              ? "Guardando cierre..."
              : "Guardar cierre"}
          </button>
          <div style={{height:24,flex:"0 0 auto"}} />
          </div>
        </div>
      </div>
    ), document.body)}


    {cierreConsolidado && ["SUPER_ADMIN","ADMIN"].includes(rolActual) && createPortal((
      <div style={{
        position:"fixed", inset:0, zIndex:100001,
        background:"rgba(15,23,42,.68)",
        display:"flex", alignItems:"center", justifyContent:"center",
        padding:12
      }}>
        <div style={{
          width:"min(1050px,96vw)",
          maxHeight:"94vh",
          overflowY:"auto",
          background:"#fff",
          borderRadius:16,
          padding:20
        }}>
          <div style={{
            display:"flex",justifyContent:"space-between",
            alignItems:"center",gap:12,flexWrap:"wrap"
          }}>
            <div>
              <h2 style={{margin:0}}>Cierre total del local</h2>
              <p style={{margin:"6px 0 0",color:"#64748b"}}>
                {obtenerNombreInstitucionConsolidado()} · {obtenerRangoTextoCierreConsolidado()}
              </p>
            </div>
            <div style={{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"}}>
              <select
                value={formatoDescargaConsolidado}
                onChange={(event)=>setFormatoDescargaConsolidado(event.target.value)}
                style={{...styles.input,width:"auto",minWidth:150,padding:"10px 12px"}}
              >
                <option value="EXCEL">Excel (.xlsx)</option>
                <option value="PDF">PDF</option>
              </select>
              <button
                type="button"
                style={styles.button}
                onClick={descargarCierreConsolidado}
                disabled={!(cierreConsolidado?.puntos || []).length}
              >
                Descargar
              </button>
              <button type="button" style={styles.outlineButton} onClick={()=>setCierreConsolidado(null)}>
                Cerrar
              </button>
            </div>
          </div>

          <div style={{
            display:"flex",
            alignItems:"flex-end",
            gap:10,
            flexWrap:"wrap",
            marginTop:16,
            padding:"12px 14px",
            border:"1px solid #dbe4f0",
            borderRadius:12,
            background:"#f8fafc"
          }}>
            <div>
              <label style={{display:"block",fontSize:12,fontWeight:800,marginBottom:5}}>
                Fecha desde
              </label>
              <input
                type="date"
                value={cierreCajaFiltros.fecha_inicio || ""}
                max={cierreCajaFiltros.fecha_fin || obtenerFechaEcuadorISO()}
                onChange={(e)=>setCierreCajaFiltros({
                  ...cierreCajaFiltros,
                  fecha_inicio:e.target.value
                })}
                style={{...styles.input,width:165,minWidth:165,padding:"9px 10px"}}
                aria-label="Fecha inicial del cierre total"
              />
            </div>

            <div>
              <label style={{display:"block",fontSize:12,fontWeight:800,marginBottom:5}}>
                Fecha hasta
              </label>
              <input
                type="date"
                value={cierreCajaFiltros.fecha_fin || ""}
                min={cierreCajaFiltros.fecha_inicio || undefined}
                max={obtenerFechaEcuadorISO()}
                onChange={(e)=>setCierreCajaFiltros({
                  ...cierreCajaFiltros,
                  fecha_fin:e.target.value
                })}
                style={{...styles.input,width:165,minWidth:165,padding:"9px 10px"}}
                aria-label="Fecha final del cierre total"
              />
            </div>

            <button
              type="button"
              style={styles.button}
              onClick={verCierreConsolidado}
              disabled={cargandoConsolidado}
            >
              {cargandoConsolidado ? "Consultando..." : "Consultar"}
            </button>
          </div>

          {(cierreConsolidado.puntos||[]).length===0 ? (
            <div style={{...styles.box,marginTop:18}}>
              No existen cierres en el rango seleccionado.
            </div>
          ) : (
            <div style={{display:"grid",gap:16,marginTop:18}}>
              {(cierreConsolidado.puntos||[]).map((c)=>{
                const d = calcularDetalleFinancieroCierre(c);
                const cuadro = (titulo, filas) => (
                  <div style={{border:"1px solid #cbd5e1",borderRadius:10,overflow:"hidden"}}>
                    <div style={{fontWeight:900,padding:"8px 10px",background:"#f8fafc"}}>{titulo}</div>
                    {filas.map(([etiqueta,valor,fuerte],idx)=>(
                      <div key={`${titulo}-${idx}`} style={{display:"grid",gridTemplateColumns:"1fr auto",gap:10,padding:"7px 10px",borderTop:"1px solid #e2e8f0",fontWeight:fuerte?800:500}}>
                        <span>{etiqueta}</span>
                        <span>{formatearMoneda(valor)}</span>
                      </div>
                    ))}
                  </div>
                );

                return (
                  <div key={c.id} style={{border:"1px solid #dbe4f0",borderRadius:14,padding:14}}>
                    <div style={{display:"flex",justifyContent:"space-between",gap:12,flexWrap:"wrap",marginBottom:12}}>
                      <div>
                        <strong style={{fontSize:17}}>{c.punto_nombre || "-"} · {c.usuario_nombre || c.usuario_correo || "-"}</strong>
                        <div style={{fontSize:13,color:"#64748b",marginTop:3}}>
                          {formatearSoloFecha(c.fecha)} · {obtenerCodigoCierre(c)}
                        </div>
                      </div>
                    </div>

                    <div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:12}}>
                      <div style={{display:"grid",gap:12}}>
                        {cuadro("RECARGAS", [
                          ["Efectivo",d.recargasEfectivo],
                          ["Transferencia",d.recargasTransferencia],
                          ["SUBTOTAL RECARGAS",d.subtotalRecargas,true],
                        ])}
                        {cuadro("VENTAS", [
                          ["Efectivo",d.ventasEfectivo],
                          ["Transferencia",d.ventasTransferencia],
                          ["Saldo",d.ventasSaldo],
                          ["Crédito",d.ventasCredito],
                          ["SUBTOTAL VENTAS",d.subtotalVentas,true],
                        ])}
                      </div>

                      <div style={{display:"grid",gap:12}}>
                        {cuadro("CUADRE", [
                          ["Total egresos",d.egresos,true],
                          ["Efectivo esperado",d.efectivoEsperado],
                          ["Efectivo contado",d.efectivoContado],
                          ["DIFERENCIA EFECTIVO",d.diferenciaEfectivo,true],
                          ["Transferencia esperada",d.transferenciaEsperada],
                          ["Transferencia comprobada",d.transferenciaContada],
                          ["DIF. TRANSFERENCIA",d.diferenciaTransferencia,true],
                        ])}
                        {cuadro("RESULTADO", [
                          ["DIFERENCIA GENERAL",d.diferenciaGeneral,true],
                          ["GRAN TOTAL",d.granTotal,true],
                        ])}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {(()=>{
            const resumen = obtenerResumenCierreConsolidadoDetallado();
            const egresos = obtenerEgresosDetalladosConsolidado();
            const recargas = obtenerRecargasDetalladasConsolidado();
            return (
              <>
                <div style={{marginTop:18,border:"2px solid #1d4ed8",borderRadius:12,padding:14,display:"flex",justifyContent:"space-between",gap:12,fontSize:19,fontWeight:900}}>
                  <span>GRAN TOTAL DEL LOCAL</span>
                  <span>{formatearMoneda(resumen.granTotal)}</span>
                </div>

                <h3 style={{margin:"22px 0 10px"}}>Detalle de egresos registrados por operario</h3>
                <div style={{border:"1px solid #cbd5e1",borderRadius:10,overflow:"hidden"}}>
                  {!egresos.length ? (
                    <div style={{padding:12}}>Sin egresos registrados en el período.</div>
                  ) : egresos.map((e,idx)=>(
                    <div key={`${e.operador}-${e.fecha}-${idx}`} style={{display:"grid",gridTemplateColumns:"150px 1fr auto",gap:10,padding:"9px 10px",borderTop:idx?"1px solid #e2e8f0":"none",alignItems:"start"}}>
                      <div>
                        <strong>{e.operador}</strong>
                        <div style={{fontSize:12,color:"#64748b"}}>{formatearSoloFecha(e.fecha)} · {e.ubicacion}</div>
                      </div>
                      <div>
                        <strong>{e.concepto}</strong>
                        {e.descripcion && e.descripcion!=="-" ? <div style={{fontSize:13,color:"#475569"}}>{e.descripcion}</div> : null}
                        {e.factura && e.factura!=="-" ? <div style={{fontSize:12,color:"#64748b"}}>Factura: {e.factura}</div> : null}
                      </div>
                      <strong>{formatearMoneda(e.total)}</strong>
                    </div>
                  ))}
                  <div style={{display:"flex",justifyContent:"space-between",gap:12,padding:"10px",borderTop:"2px solid #94a3b8",fontWeight:900}}>
                    <span>TOTAL EGRESOS</span>
                    <span>{formatearMoneda(resumen.egresos)}</span>
                  </div>
                </div>

                <h3 style={{margin:"22px 0 10px"}}>Detalle de recargas registradas</h3>
                <div style={{border:"1px solid #cbd5e1",borderRadius:10,overflow:"hidden"}}>
                  {!recargas.length ? (
                    <div style={{padding:12}}>Sin recargas registradas en el período.</div>
                  ) : recargas.map((r,idx)=>(
                    <div
                      key={`${r.alumno}-${r.fecha}-${idx}`}
                      style={{
                        display:"grid",
                        gridTemplateColumns:"130px 1fr 150px auto",
                        gap:10,
                        padding:"9px 10px",
                        borderTop:idx?"1px solid #e2e8f0":"none",
                        alignItems:"center"
                      }}
                    >
                      <div style={{fontSize:13,color:"#475569"}}>
                        {formatearSoloFecha(r.fecha)}
                      </div>
                      <strong>{r.alumno}</strong>
                      <div>{r.forma_pago}</div>
                      <strong>{formatearMoneda(r.valor)}</strong>
                    </div>
                  ))}
                  <div style={{display:"flex",justifyContent:"space-between",gap:12,padding:"10px",borderTop:"2px solid #94a3b8",fontWeight:900}}>
                    <span>TOTAL RECARGAS</span>
                    <span>{formatearMoneda(resumen.subtotalRecargas)}</span>
                  </div>
                </div>
              </>
            );
          })()}
        </div>
      </div>
    ), document.body)}

    {cierreDetalle && createPortal((
      <div style={{ position:"fixed", top:0, left:0, right:0, bottom:0, width:"100vw", height:"100dvh", minHeight:"100vh", background:"rgba(15,23,42,.65)", zIndex:100000, padding:"8px", boxSizing:"border-box", overflow:"hidden", display:"flex", alignItems:"stretch", justifyContent:"center" }}>
        <div style={{width:"100%",maxWidth:900,minWidth:0,height:"calc(100dvh - 16px)",maxHeight:"calc(100dvh - 16px)",margin:"0 auto",background:"white",borderRadius:14,boxSizing:"border-box",overflow:"hidden",display:"flex",flexDirection:"column"}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,flexWrap:"wrap",padding:"14px",borderBottom:"1px solid #e5e7eb",flex:"0 0 auto",background:"#fff",position:"relative",zIndex:2}}>
            <h2 style={{margin:"0",fontSize:"clamp(22px,4vw,32px)"}}>Detalle de cierre de caja</h2>
            <div style={{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"}}>
              {["ADMIN","SUPER_ADMIN"].includes(rolActual) && (
                <button
                  type="button"
                  style={{...styles.outlineButton,flexShrink:0}}
                  onClick={()=>abrirDiagnosticoCierre(cierreDetalle)}
                >
                  Diagnóstico
                </button>
              )}
              <button
                style={{...styles.outlineButton,flexShrink:0}}
                onClick={()=>setCierreDetalle(null)}
              >
                ✕
              </button>
            </div>
          </div>
          <div style={{flex:"1 1 auto",minHeight:0,overflowY:"auto",overflowX:"hidden",WebkitOverflowScrolling:"touch",touchAction:"pan-y",overscrollBehaviorY:"contain",padding:"14px",boxSizing:"border-box"}}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns:
                typeof window !== "undefined" && window.innerWidth <= 1280
                  ? "1fr"
                  : "repeat(3,minmax(0,1fr))",
              gap: 12,
              marginTop: 18,
              minWidth: 0,
            }}
          >
            {[
              ["Código de cierre", obtenerCodigoCierre(cierreDetalle)],
              ["Fecha de cierre", formatearSoloFecha(cierreDetalle.fecha)],
              ["Ubicación", cierreDetalle.punto_nombre || "HISTÓRICO"],
              ["Jornada", cierreDetalle.jornada_id ? `#${cierreDetalle.jornada_id}` : "-"],
              ["Operador", cierreDetalle.usuario_nombre || cierreDetalle.usuario_correo || "-"],
              ["Hora apertura", cierreDetalle.periodo_desde_ecuador || "-"],
              ["Hora cierre", cierreDetalle.periodo_hasta_ecuador || `${cierreDetalle.fecha_cierre_ecuador || ""} ${cierreDetalle.hora_cierre_ecuador || ""}`.trim() || "-"],
              ["Unidad educativa", institucionActiva?.nombre],
              ["RECARGAS - Efectivo", formatearMoneda(cierreDetalle.recargas_efectivo)],
              ["RECARGAS - Transferencia", formatearMoneda(cierreDetalle.recargas_transferencia)],
              ["SUBTOTAL RECARGAS", formatearMoneda(subtotalRecargasCierre(cierreDetalle))],
              ["VENTAS - Efectivo", formatearMoneda(cierreDetalle.ventas_efectivo)],
              ["VENTAS - Transferencia", formatearMoneda(cierreDetalle.ventas_transferencia)],
              ["VENTAS - Saldo", formatearMoneda(cierreDetalle.ventas_saldo)],
              ["VENTAS - Crédito", formatearMoneda(cierreDetalle.ventas_credito)],
              ["VENTAS - Tarjeta histórico", formatearMoneda(cierreDetalle.ventas_tarjeta)],
              ["SUBTOTAL VENTAS", formatearMoneda(subtotalVentasCierre(cierreDetalle))],
              ["SUBTOTAL EGRESOS", formatearMoneda(subtotalEgresosCierre(cierreDetalle))],
              ["EFECTIVO ESPERADO", formatearMoneda(efectivoEsperadoCierre(cierreDetalle))],
              ["EFECTIVO CONTADO", formatearMoneda(cierreDetalle.efectivo_contado)],
              ["DIFERENCIA EFECTIVO", formatearMoneda(
                Number(cierreDetalle.efectivo_contado || 0) -
                efectivoEsperadoCierre(cierreDetalle)
              )],
              ["TARJETA CONTADA", formatearMoneda(cierreDetalle.tarjeta_manual)],
              ["DIFERENCIA TARJETA", formatearMoneda(cierreDetalle.diferencia_tarjeta)],
              ["TRANSFERENCIA CONTADA", formatearMoneda(cierreDetalle.transferencia_manual)],
              ["DIFERENCIA TRANSFERENCIA", formatearMoneda(cierreDetalle.diferencia_transferencia)],
              ["DIFERENCIA GENERAL", formatearMoneda(cierreDetalle.diferencia_general)],
              ["GRAN TOTAL", formatearMoneda(granTotalCierre(cierreDetalle))],
              [
                "Observación",
                cierreDetalle.observacion_automatica ||
                  cierreDetalle.observacion ||
                  "-",
              ],
            ].map(([etiqueta, valor]) => (
              <div
                key={etiqueta}
                style={{
                  minWidth: 0,
                  padding:
                    typeof window !== "undefined" && window.innerWidth <= 1280
                      ? "8px 10px"
                      : "10px 12px",
                  border: "1px solid #e5e7eb",
                  borderRadius: 10,
                  background: "#fff",
                }}
              >
                <div
                  style={{
                    color: "#64748b",
                    fontSize: 14,
                    marginBottom: 4,
                  }}
                >
                  {etiqueta}:
                </div>
                <strong
                  style={{
                    display: "block",
                    overflowWrap: "anywhere",
                  }}
                >
                  {valor || "-"}
                </strong>
              </div>
            ))}
          </div>
          {["ADMIN", "SUPER_ADMIN"].includes(rolActual) && cierreDetalle.control_stock && (
            <div style={{marginTop:24}}>
              <h3>Control de stock guardado con este cierre</h3>

              <div
                style={{
                  display:"grid",
                  gridTemplateColumns:"repeat(auto-fit,minmax(170px,1fr))",
                  gap:10,
                  marginBottom:12,
                }}
              >
                <div style={{padding:10,border:"1px solid #dbeafe",borderRadius:10}}>
                  <div style={{color:"#64748b",fontSize:13}}>Stock disponible</div>
                  <strong>{formatearMoneda(cierreDetalle.control_stock.valor_disponible)}</strong>
                </div>
                <div style={{padding:10,border:"1px solid #bbf7d0",borderRadius:10}}>
                  <div style={{color:"#64748b",fontSize:13}}>Vendido según stock</div>
                  <strong>{formatearMoneda(cierreDetalle.control_stock.valor_vendido)}</strong>
                </div>
                <div style={{padding:10,border:"1px solid #fed7aa",borderRadius:10}}>
                  <div style={{color:"#64748b",fontSize:13}}>Salidas no venta</div>
                  <strong>{formatearMoneda(cierreDetalle.control_stock.valor_salidas_no_venta)}</strong>
                </div>
                <div style={{padding:10,border:"2px solid #f59e0b",borderRadius:10,background:"#fffbeb"}}>
                  <div style={{color:"#92400e",fontSize:13}}>Stock no vendido esperado</div>
                  <strong>{formatearMoneda(cierreDetalle.control_stock.valor_final_esperado)}</strong>
                </div>
              </div>

              <div style={{...styles.tableWrap,maxHeight:320,overflowY:"auto"}}>
                <table style={{...styles.table,minWidth:920}}>
                  <thead>
                    <tr>
                      <th style={styles.th}>Producto</th>
                      <th style={styles.th}>Inicio</th>
                      <th style={styles.th}>Entradas</th>
                      <th style={styles.th}>Recibido</th>
                      <th style={styles.th}>Vendido</th>
                      <th style={styles.th}>Transferido</th>
                      <th style={styles.th}>Baja/Cortesía</th>
                      <th style={styles.th}>Final esperado</th>
                      <th style={styles.th}>Valor final</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(cierreDetalle.control_stock.detalle || []).map((fila)=>(
                      <tr key={`detalle-stock-${fila.producto_id}`}>
                        <td style={styles.td}><strong>{fila.producto}</strong></td>
                        <td style={styles.td}>{Number(fila.stock_inicial || 0)}</td>
                        <td style={styles.td}>{Number(fila.ingresos || 0)}</td>
                        <td style={styles.td}>{Number(fila.transferencias_entrada || 0)}</td>
                        <td style={styles.td}>{Number(fila.vendidos || 0)}</td>
                        <td style={styles.td}>{Number(fila.transferencias_salida || 0)}</td>
                        <td style={styles.td}>
                          {Number(fila.bajas || 0) + Number(fila.cortesias || 0)}
                        </td>
                        <td style={{...styles.td,fontWeight:900}}>
                          {Number(fila.stock_final_esperado || 0)}
                        </td>
                        <td style={{...styles.td,fontWeight:900}}>
                          {formatearMoneda(fila.valor_final_esperado)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <h3 style={{marginTop:24}}>Conteo de billetes y monedas</h3>
          <div style={styles.tableWrap}><table style={styles.table}><thead><tr><th style={styles.th}>Denominación</th><th style={styles.th}>Tipo</th><th style={styles.th}>Cantidad</th><th style={styles.th}>Total</th></tr></thead><tbody>{(cierreDetalle.denominaciones||[]).map((d,i)=><tr key={i}><td style={styles.td}>{Number(d.denominacion).toFixed(2)}</td><td style={styles.td}>{d.tipo}</td><td style={styles.td}>{d.cantidad}</td><td style={styles.td}>{formatearMoneda(d.total)}</td></tr>)}</tbody></table></div>
          <h3 style={{marginTop:24}}>Egresos incluidos en este cierre</h3>
          <div style={styles.tableWrap}><table style={styles.table}><thead><tr><th style={styles.th}>Fecha</th><th style={styles.th}>Tipo persona</th>
                <th style={styles.th}>Nombre</th><th style={styles.th}>Tipo</th><th style={styles.th}>Factura</th><th style={styles.th}>Valor</th><th style={styles.th}>Usuario</th></tr></thead><tbody>{(cierreDetalle.egresos||[]).length===0?<tr><td colSpan={6} style={styles.td}>No hubo egresos activos en este cierre.</td></tr>:(cierreDetalle.egresos||[]).map((e)=><tr key={e.id}><td style={styles.td}>{formatearSoloFecha(e.fecha)}</td><td style={styles.td}>{e.nombre_egreso}</td><td style={styles.td}>{e.tipo_egreso}</td><td style={styles.td}>{e.numero_factura||'-'}</td><td style={styles.td}>{formatearMoneda(e.total)}</td><td style={styles.td}>{e.usuario||e.usuario_nombre||'-'}</td></tr>)}</tbody></table></div>
          <button
            style={{ ...styles.button, marginTop: 20 }}
            onClick={() => imprimirCierreCaja(cierreDetalle)}
          >
            Imprimir
          </button>
          <div style={{height:24,flex:"0 0 auto"}} />
          </div>
        </div>
      </div>
    ), document.body)}
  </>
)}

{vista === "reporte_productos" && (
  <div style={styles.card}>
    <div style={styles.reporteHeader}>
      <div>
        <h2 style={{ margin: 0 }}>Reporte de Productos Vendidos</h2>
      </div>
    </div>

    <div style={styles.filtrosRow}>
      <div style={styles.filterGroup}>
        <label style={styles.label}>Fecha inicial</label>
        <input
          type="date"
          value={productosFiltros.fecha_inicio}
          onChange={(e) =>
            setProductosFiltros({
              ...productosFiltros,
              fecha_inicio: e.target.value,
            })
          }
          style={styles.input}
        />
      </div>

      <div style={styles.filterGroup}>
        <label style={styles.label}>Fecha final</label>
        <input
          type="date"
          value={productosFiltros.fecha_fin}
          onChange={(e) =>
            setProductosFiltros({
              ...productosFiltros,
              fecha_fin: e.target.value,
            })
          }
          style={styles.input}
        />
      </div>

      <div style={styles.filterGroup}>
        <label style={styles.label}>Operador</label>
        <select
          value={productosFiltros.operador || ""}
          onChange={(e) =>
            setProductosFiltros({
              ...productosFiltros,
              operador: e.target.value,
            })
          }
          style={styles.input}
        >
          <option value="">Todos</option>
          {Array.from(
            new Set(
              ventasEnriquecidas.map(
                (venta) => venta.operador_visual || "Sistema"
              )
            )
          ).map((operador) => (
            <option key={operador} value={operador}>
              {operador}
            </option>
          ))}
        </select>
      </div>

      <div style={styles.filterGroup}>
        <label style={styles.label}>Ubicación</label>
        <select
          value={productosFiltros.ubicacion || ""}
          onChange={(e) =>
            setProductosFiltros({
              ...productosFiltros,
              ubicacion: e.target.value,
            })
          }
          style={styles.input}
        >
          <option value="">Todas</option>
          {[...new Set([
            ...(puntosOperacion || []).map((p) =>
              String(p?.nombre || "").trim().toUpperCase()
            ),
            ...ventasEnriquecidas.map((venta) =>
              normalizarUbicacionFrontend(
                venta.ubicacion_visual || venta.ubicacion || "",
                institucionActivaId
              )
            ),
          ].filter((ubicacion) =>
            ubicacion &&
            ubicacion !== "PRINCIPAL"
          ))].map((ubicacion) => (
            <option key={ubicacion} value={ubicacion}>
              {ubicacion}
            </option>
          ))}
        </select>
      </div>

      <div style={styles.filterGroup}>
        <label style={styles.label}>Forma de pago</label>
        <select
          value={productosFiltros.metodo_pago || ""}
          onChange={(e) =>
            setProductosFiltros({
              ...productosFiltros,
              metodo_pago: e.target.value,
            })
          }
          style={styles.input}
        >
          <option value="">Todas</option>
          <option value="EFECTIVO">Efectivo</option>
          <option value="TRANSFERENCIA">Transferencia</option>
          <option value="SALDO">Saldo</option>
          <option value="CREDITO">Crédito</option>
          <option value="CREDITO_PROFESOR">Cuenta por pagar</option>
        </select>
      </div>

      <div style={styles.filterGroup}>
        <label style={styles.label}>Comprado</label>
        <select
          value={productosFiltros.comprado || ""}
          onChange={(e) =>
            setProductosFiltros({
              ...productosFiltros,
              comprado: e.target.value,
            })
          }
          style={styles.input}
        >
          <option value="">Todos</option>
          <option value="SI">Sí</option>
          <option value="NO">No</option>
        </select>
      </div>
    </div>

    <div style={styles.filterActions}>
      <button
        style={{
          ...styles.button,
          minWidth: 150,
          minHeight: 52,
          padding: "12px 26px",
          fontSize: 18,
          fontWeight: 800,
          background: "#2563eb",
          color: "#ffffff",
          border: "1px solid #2563eb",
          borderRadius: 12,
          cursor: "pointer",
        }}
        onClick={() => consultarProductos()}
      >
        Consultar
      </button>

      <button
        style={styles.outlineButton}
        onClick={() =>
          setProductosFiltros({
            fecha_inicio: "",
            fecha_fin: "",
            operador: "",
            ubicacion: "",
            metodo_pago: "",
            comprado: "",
            texto: "",
          })
        }
      >
        Borrar filtros
      </button>
    </div>

    <div style={styles.reportToolbar}>
      <input
        type="text"
        placeholder="Buscar"
        value={productosFiltros.texto || ""}
        onChange={(e) =>
          setProductosFiltros({
            ...productosFiltros,
            texto: e.target.value,
          })
        }
        style={styles.searchInput}
      />

      <div style={{
        display:"flex",
        gap:12,
        flexWrap:"wrap",
      }}>
        <button
          style={styles.exportButton}
          onClick={exportarProductosVendidos}
        >
          Exportar Excel
        </button>

        <button
          style={{
            ...styles.exportButton,
            borderColor:"#dc2626",
            color:"#dc2626",
          }}
          onClick={exportarProductosVendidosPdf}
        >
          Exportar PDF
        </button>
      </div>
    </div>

    <div style={{ marginTop: 20 }}>
      <div style={styles.tableHeaderProductos}>
        <span>Nombre</span>
        <span>Código</span>
        <span>Categoría</span>
        <span>Descripción</span>
        <span>Forma de pago</span>
        <span>Cantidad</span>
        <span>Total de Ventas</span>
      </div>

      {productosVendidos.length === 0 ? (
        <div style={styles.emptyState}>
          No hay productos vendidos para mostrar
        </div>
      ) : (
        productosVendidos
          .filter((p) => {
            if (!productosFiltros.texto) return true;
            const texto = productosFiltros.texto.toLowerCase();
            return (
              String(p.nombre || "").toLowerCase().includes(texto) ||
              String(p.codigo || "").toLowerCase().includes(texto) ||
              String(p.categoria || "").toLowerCase().includes(texto) ||
              String(p.descripcion || "").toLowerCase().includes(texto) ||
              String(p.forma_pago || "").toLowerCase().includes(texto)
            );
          })
          .map((p, index) => (
            <div key={p.id || index} style={styles.rowTablaProductos}>
              <span>{p.nombre || "-"}</span>
              <span>{p.codigo || "-"}</span>
              <span>{p.categoria || "-"}</span>
              <span>{p.descripcion || "-"}</span>
              <span>{p.forma_pago || "-"}</span>
              <span>{p.cantidad || 0}</span>
              <span>${Number(p.total || 0).toFixed(2)}</span>
            </div>
          ))
      )}
    </div>

    <div style={{ marginTop: 28, borderTop: "1px solid #e2e8f0", paddingTop: 20 }}>
      <h3 style={{ margin: "0 0 8px" }}>Detalle por venta: hora y usuario vendedor</h3>
      <p style={{ marginTop: 0, color: "#64748b" }}>
        Presiona Consultar para actualizar el detalle con los mismos filtros. El resumen superior permanece sin cambios.
      </p>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
        <button style={styles.exportButton} onClick={exportarDetalleProductosVendidos}>
          Exportar detalle Excel
        </button>
        <button style={styles.exportButton} onClick={exportarDetalleProductosVendidosPdf}>
          Exportar detalle PDF
        </button>
      </div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ ...styles.table, minWidth: 1050 }}>
          <thead><tr>
            {["Orden", "Fecha", "Hora", "Usuario vendedor", "Ubicación", "Producto", "Forma de pago", "Cantidad", "Total"].map((titulo) => (
              <th key={titulo} style={styles.th}>{titulo}</th>
            ))}
          </tr></thead>
          <tbody>
            {detalleProductosVendidosFiltrado.length === 0 ? (
              <tr><td colSpan={9} style={styles.td}>No hay ventas detalladas. Presiona Consultar.</td></tr>
            ) : detalleProductosVendidosFiltrado.slice(0, 300).map((fila) => (
              <tr key={fila.id}>
                <td style={styles.td}>{fila.venta_id}</td>
                <td style={styles.td}>{formatearSoloFecha(fila.fecha)}</td>
                <td style={styles.td}>{fila.fecha ? new Date(fila.fecha).toLocaleTimeString("es-EC", { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "-"}</td>
                <td style={styles.td}>{fila.operador}</td>
                <td style={styles.td}>{fila.ubicacion}</td>
                <td style={styles.td}>{fila.producto}</td>
                <td style={styles.td}>{fila.forma_pago}</td>
                <td style={styles.td}>{fila.cantidad}</td>
                <td style={styles.td}>${Number(fila.total || 0).toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {detalleProductosVendidosFiltrado.length > 300 && (
        <p style={{ color: "#64748b" }}>Se muestran las primeras 300 líneas para mantener la pantalla fluida. Las exportaciones incluyen las {detalleProductosVendidosFiltrado.length} líneas.</p>
      )}
    </div>
  </div>
)}

{vista === "egresos_diarios" && (
  <div style={styles.card}>
    <div style={styles.pageHeaderSmall}>
      <div>
        <h2 style={{ margin: 0, fontSize: "28px", color: "#0f172a" }}>
          Egresos diarios
        </h2>
      </div>

      {puede("egresos.gestionar") && (
        <button
          style={styles.secondaryButton}
          onClick={() => {
            const abrir = !mostrarCrearEgreso;

            if (abrir) {
              cargarProveedoresStock();
            }

            if (abrir && !editandoEgresoId) {
              setEgresoForm((actual) => ({
                ...actual,
                negocio: obtenerLocalEgresoPorInstitucion(
                  obtenerInstitucionActivaId()
                ),
                fecha: actual.fecha || obtenerFechaEcuadorISO(),
                tipo_documento: actual.tipo_documento || "FACTURA",
                tipo_egreso: "Efectivo",
              }));
            }

            setMostrarCrearEgreso(abrir);
          }}
        >
          {mostrarCrearEgreso ? "Cerrar formulario" : "Crear egreso"}
        </button>
      )}
    </div>

    {mostrarCrearEgreso && puede("egresos.gestionar") && (
      <div style={{ ...styles.box, marginBottom: 20, padding: 20 }}>
        <div style={styles.filtersGrid}>
          <div style={styles.filterField}>
            <label style={styles.label}>Local</label>
            <input
              type="text"
              value={obtenerLocalEgresoPorInstitucion(
                obtenerInstitucionActivaId()
              )}
              readOnly
              style={{
                ...styles.input,
                background: "#f8fafc",
                cursor: "not-allowed",
                fontWeight: 700,
              }}
              title="El local se define automáticamente al ingresar al sistema."
            />
          </div>

          <div style={styles.filterField}>
            <label style={styles.label}>Fecha</label>
            <input
              type="date"
              value={egresoForm.fecha}
              onChange={(e) =>
                setEgresoForm({ ...egresoForm, fecha: e.target.value })
              }
              style={styles.input}
            />
          </div>

          <div style={styles.filterField}>
            <label style={styles.label}>Nombre del proveedor</label>
            <select
              value={egresoForm.proveedor_id}
              onChange={(e) => {
                const proveedorId = e.target.value;
                const proveedor = proveedoresStock.find(
                  (item) => Number(item.id) === Number(proveedorId)
                );

                setEgresoForm({
                  ...egresoForm,
                  proveedor_id: proveedorId,
                  proveedor_nombre: proveedor?.nombre || "",
                  // Se conserva nombre_egreso por compatibilidad con cierres/reportes existentes.
                  nombre_egreso: proveedor?.nombre || "",
                });
              }}
              style={styles.input}
            >
              <option value="">Seleccionar proveedor</option>
              {proveedoresStock.map((proveedor) => (
                <option key={proveedor.id} value={proveedor.id}>
                  {proveedor.nombre}
                  {proveedor.ruc ? ` - ${proveedor.ruc}` : ""}
                </option>
              ))}
            </select>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
              <button
                type="button"
                style={styles.outlineButton}
                onClick={() =>
                  document.getElementById("importar-proveedores-egresos")?.click()
                }
                disabled={importandoProveedoresStock}
              >
                {importandoProveedoresStock
                  ? "Importando..."
                  : "Importar proveedores"}
              </button>

              <button
                type="button"
                style={styles.outlineButton}
                onClick={descargarPlantillaProveedoresStock}
              >
                Descargar plantilla
              </button>

              <input
                id="importar-proveedores-egresos"
                type="file"
                accept=".xlsx,.xls"
                onChange={importarProveedoresStockExcel}
                style={{ display: "none" }}
              />
            </div>

            <div style={{ fontSize: 12, color: "#64748b", marginTop: 6 }}>
              Excel: NOMBRE | RUC_CEDULA
            </div>
          </div>

          <div style={styles.filterField}>
            <label style={styles.label}>Total</label>
            <input
              type="number"
              step="0.01"
              value={egresoForm.total}
              onChange={(e) =>
                setEgresoForm({ ...egresoForm, total: e.target.value })
              }
              style={styles.input}
              placeholder="0.00"
            />
          </div>

          <div style={styles.filterField}>
            <label style={styles.label}>Número de factura</label>
            <input
              type="text"
              value={egresoForm.numero_factura}
              onChange={(e) =>
                setEgresoForm({
                  ...egresoForm,
                  numero_factura: e.target.value,
                })
              }
              style={styles.input}
              placeholder="001-002-000028733"
            />
          </div>

          <div style={styles.filterField}>
            <label style={styles.label}>Tipo de documento</label>
            <select
              value={egresoForm.tipo_documento}
              onChange={(e) =>
                setEgresoForm({
                  ...egresoForm,
                  tipo_documento: e.target.value,
                  tipo_egreso: "Efectivo",
                })
              }
              style={styles.input}
            >
              <option value="FACTURA">FACTURA</option>
              <option value="NOTA_DE_VENTA">NOTA DE VENTA</option>
              <option value="RECIBO_SIMPLE">RECIBO SIMPLE</option>
              <option value="ANTICIPO_SUELDO">ANTICIPO SUELDO</option>
              <option value="PROVISIONAL">PROVISIONAL</option>
            </select>
          </div>

          <div style={styles.filterField}>
            <label style={styles.label}>Tipo de egreso</label>
            <input
              type="text"
              value="Efectivo"
              readOnly
              style={{ ...styles.input, background: "#f1f5f9", color: "#334155" }}
            />
          </div>

          <div style={styles.filterField}>
            <label style={styles.label}>Estado</label>
            <select
              value={egresoForm.estado}
              onChange={(e) =>
                setEgresoForm({ ...egresoForm, estado: e.target.value })
              }
              style={styles.input}
            >
              <option value="ACTIVO">ACTIVO</option>
              <option value="ANULADO">ANULADO</option>
            </select>
          </div>

          <div style={styles.filterFieldWide}>
            <label style={styles.label}>Descripción</label>
            <input
              type="text"
              value={egresoForm.descripcion}
              onChange={(e) =>
                setEgresoForm({ ...egresoForm, descripcion: e.target.value })
              }
              style={styles.input}
              placeholder="Detalle del pago o gasto"
            />
          </div>
        </div>

        <div style={styles.filterButtons}>
          <button
            style={styles.button}
onClick={guardarEgreso}
          >
            Guardar egreso
          </button>
        </div>
      </div>
    )}

    <div style={styles.filtersGrid}>
      <div style={styles.filterField}>
        <label style={styles.label}>Fecha inicial</label>
        <input
          type="date"
          value={egresosFiltros.fecha_inicio}
          onChange={(e) =>
            setEgresosFiltros({
              ...egresosFiltros,
              fecha_inicio: e.target.value,
            })
          }
          style={styles.input}
        />
      </div>

      <div style={styles.filterField}>
        <label style={styles.label}>Fecha final</label>
        <input
          type="date"
          value={egresosFiltros.fecha_fin}
          onChange={(e) =>
            setEgresosFiltros({
              ...egresosFiltros,
              fecha_fin: e.target.value,
            })
          }
          style={styles.input}
        />
      </div>

      <div style={styles.filterFieldWide}>
        <label style={styles.label}>Buscar</label>
        <input
          type="text"
          value={egresosFiltros.texto}
          onChange={(e) =>
            setEgresosFiltros({
              ...egresosFiltros,
              texto: e.target.value,
            })
          }
          style={styles.searchInput}
          placeholder="Buscar"
        />
      </div>
    </div>

    <div style={styles.filterButtons}>
      <button style={styles.button} onClick={cargarEgresos}>Consultar</button>

      <button
        style={styles.outlineButton}
        onClick={() =>
          setEgresosFiltros({
            fecha_inicio: "",
            fecha_fin: "",
            texto: "",
          })
        }
      >
        Borrar filtros
      </button>

      <button
        type="button"
        style={styles.exportButton}
        onClick={exportarEgresosExcel}
      >
        EXPORTAR EXCEL
      </button>

      <button
        type="button"
        style={styles.outlineButton}
        onClick={exportarEgresosPDF}
      >
        EXPORTAR PDF
      </button>

      {esAdminEgresos && (
        <>
          <button
            type="button"
            style={styles.outlineButton}
            onClick={seleccionarTodosEgresosVisibles}
          >
            Seleccionar todo
          </button>

          <button
            type="button"
            style={styles.deleteIconButton}
            disabled={!egresosSeleccionadosBorrar.length}
            onClick={eliminarEgresosSeleccionados}
            title="Eliminar egresos seleccionados"
          >
            🗑️ {egresosSeleccionadosBorrar.length || ""}
          </button>
        </>
      )}
    </div>

    <div style={{ marginTop: 20, overflowX: "auto" }}>
      <table style={styles.table}>
        <thead>
          <tr>
            {esAdminEgresos && <th style={styles.th}>Sel.</th>}
            <th style={styles.th}>Local</th>
            <th style={styles.th}>Operador</th>
            <th style={styles.th}>Fecha</th>
            <th style={styles.th}>Nombre del proveedor</th>
            <th style={styles.th}>Total</th>
            <th style={styles.th}>Descripción</th>
            <th style={styles.th}>Estado</th>
            <th style={styles.th}>Número de documento</th>
            <th style={styles.th}>Tipo de documento</th>
            <th style={styles.th}>Tipo de egreso</th>
            <th style={styles.th}>Acciones</th>
          </tr>
        </thead>
        <tbody>
          {egresosDiarios
            .filter((egreso) => {
              const cumpleInicio =
                !egresosFiltros.fecha_inicio ||
                (egreso.fecha && egreso.fecha >= egresosFiltros.fecha_inicio);

              const cumpleFin =
                !egresosFiltros.fecha_fin ||
                (egreso.fecha && egreso.fecha <= egresosFiltros.fecha_fin);

              const texto = egresosFiltros.texto.toLowerCase();

              const cumpleTexto =
                !texto ||
                String(egreso.negocio || "").toLowerCase().includes(texto) ||
                String(egreso.nombre_egreso || "").toLowerCase().includes(texto) ||
                String(egreso.descripcion || "").toLowerCase().includes(texto) ||
                String(egreso.numero_factura || "").toLowerCase().includes(texto);

              return cumpleInicio && cumpleFin && cumpleTexto;
            })
            .map((egreso) => (
              <tr key={egreso.id}>
                {esAdminEgresos && (
                  <td style={styles.td}>
                    <input
                      type="checkbox"
                      checked={egresosSeleccionadosBorrar.some(
                        (id) => Number(id) === Number(egreso.id)
                      )}
                      onChange={() => alternarEgresoSeleccionadoBorrar(egreso.id)}
                      aria-label={`Seleccionar egreso ${egreso.id}`}
                    />
                  </td>
                )}
                <td style={styles.td}>{egreso.negocio}</td>
                <td style={styles.td}>
                  {egreso.usuario_nombre ||
                    egreso.usuario ||
                    "-"}
                </td>
                <td style={styles.td}>{formatearSoloFecha(egreso.fecha)}</td>
                <td style={styles.td}>{egreso.nombre_egreso}</td>
                <td style={styles.td}>${Number(egreso.total || 0).toFixed(2)}</td>
                <td style={styles.td}>{egreso.descripcion}</td>
                <td style={styles.td}>{egreso.estado}</td>
                <td style={styles.td}>{egreso.numero_factura}</td>
                <td style={styles.td}>
                  {String(egreso.tipo_documento || "FACTURA").replace(/_/g, " ")}
                </td>
                <td style={styles.td}>{egreso.tipo_egreso || "Efectivo"}</td>
                <td style={styles.td}>
                  {puede("egresos.gestionar") ? (
                    <div style={{ display: "flex", gap: 8 }}>
                      <button
                        style={styles.editIconButton}
                        onClick={() => {
                          setEgresoForm({
                            negocio: obtenerLocalEgresoPorInstitucion(
                              obtenerInstitucionActivaId()
                            ),
                            usuario: egreso.usuario || "",
                            fecha: normalizarFechaISO(egreso.fecha) || "",
                            nombre_egreso:
                              egreso.proveedor_nombre ||
                              egreso.nombre_egreso ||
                              "",
                            proveedor_id: egreso.proveedor_id
                              ? String(egreso.proveedor_id)
                              : "",
                            proveedor_nombre:
                              egreso.proveedor_nombre ||
                              egreso.nombre_egreso ||
                              "",
                            total: egreso.total || "",
                            descripcion: egreso.descripcion || "",
                            estado: egreso.estado || "ACTIVO",
                            numero_factura: egreso.numero_factura || "",
                            tipo_documento: egreso.tipo_documento || "FACTURA",
                            tipo_egreso: "Efectivo",
                          });
                          setEditandoEgresoId(egreso.id);
                          setMostrarCrearEgreso(true);
                        }}
                      >
                        ✎
                      </button>

                      {esAdminEgresos && (
                        <button
                          style={styles.deleteIconButton}
                          onClick={() => eliminarEgreso(egreso)}
                          title="Eliminar egreso"
                        >
                          🗑
                        </button>
                      )}
                    </div>
                  ) : (
                    <span style={{ color: "#64748b" }}>Solo consulta</span>
                  )}
                </td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  </div>
)}

{vista === "reporte_productos_dia" && (
  <div style={styles.card}>
    <div style={styles.reporteHeader}>
      <div>
        <h2 style={{ margin: 0 }}>Reporte de Productos Vendidos por Día</h2>
      </div>
    </div>

    <div style={styles.filtrosRow}>
      <div style={styles.filterGroup}>
        <label style={styles.label}>Fecha inicial</label>
        <input
          type="date"
          value={productosPorDiaFiltros.fecha_inicio}
          onChange={(e) =>
            setProductosPorDiaFiltros({
              ...productosPorDiaFiltros,
              fecha_inicio: e.target.value,
            })
          }
          style={styles.input}
        />
      </div>

      <div style={styles.filterGroup}>
        <label style={styles.label}>Fecha final</label>
        <input
          type="date"
          value={productosPorDiaFiltros.fecha_fin}
          onChange={(e) =>
            setProductosPorDiaFiltros({
              ...productosPorDiaFiltros,
              fecha_fin: e.target.value,
            })
          }
          style={styles.input}
        />
      </div>

      <div style={styles.filterGroup}>
        <label style={styles.label}>Ubicación</label>
        <select
          value={productosPorDiaFiltros.ubicacion || ""}
          onChange={(e) =>
            setProductosPorDiaFiltros({
              ...productosPorDiaFiltros,
              ubicacion: e.target.value,
            })
          }
          style={styles.input}
        >
          <option value="">Todas</option>

          {[...new Set([
            ...(puntosOperacion || []).map((p) =>
              String(p?.nombre || "").trim().toUpperCase()
            ),
            ...ventasEnriquecidas.map((venta) =>
              String(
                venta.ubicacion_visual ||
                venta.ubicacion ||
                ""
              )
                .trim()
                .toUpperCase()
            ),
          ].filter((ubicacion) =>
            ubicacion &&
            ubicacion !== "PRINCIPAL"
          ))].map((ubicacion) => (
            <option
              key={ubicacion}
              value={ubicacion}
            >
              {ubicacion}
            </option>
          ))}
        </select>
      </div>

      <div style={styles.filterGroup}>
        <label style={styles.label}>Comprado</label>
        <select
          value={productosPorDiaFiltros.comprado || ""}
          onChange={(e) =>
            setProductosPorDiaFiltros({
              ...productosPorDiaFiltros,
              comprado: e.target.value,
            })
          }
          style={styles.input}
        >
          <option value="">Todos</option>
          <option value="SI">Sí</option>
          <option value="NO">No</option>
        </select>
      </div>
    </div>

    <div style={styles.filterActions}>
      <button
        style={styles.outlineButton}
        onClick={() =>
          setProductosPorDiaFiltros({
            fecha_inicio: "",
            fecha_fin: "",
            ubicacion: "",
            comprado: "",
            texto: "",
          })
        }
      >
        Borrar filtros
      </button>

      <button
        style={{
          ...styles.button,
          minWidth: 150,
          minHeight: 52,
          padding: "12px 26px",
          fontSize: 18,
          fontWeight: 800,
          background: "#2563eb",
          color: "#ffffff",
          border: "1px solid #2563eb",
          borderRadius: 12,
          cursor: "pointer",
        }}
        onClick={consultarProductosPorDia}
      >
        Consultar
      </button>

      <button
        style={styles.exportButton}
        onClick={exportarProductosVendidosPorDia}
      >
        Exportar Excel
      </button>

      <button
        style={{
          ...styles.exportButton,
          borderColor: "#dc2626",
          color: "#dc2626",
        }}
        onClick={exportarProductosVendidosPorDiaPdf}
      >
        Exportar PDF
      </button>
    </div>

    <div style={styles.reportToolbar}>
      <input
        type="text"
        placeholder="Buscar"
        value={productosPorDiaFiltros.texto || ""}
        onChange={(e) =>
          setProductosPorDiaFiltros({
            ...productosPorDiaFiltros,
            texto: e.target.value,
          })
        }
        style={styles.searchInput}
      />
    </div>

    <div style={{ marginTop: 20, overflowX: "auto" }}>
      <div style={styles.tableHeaderProductosDia}>
        <span>Producto</span>
        <span>Categoría</span>
        <span>Domingo</span>
        <span>Lunes</span>
        <span>Martes</span>
        <span>Miércoles</span>
        <span>Jueves</span>
        <span>Viernes</span>
        <span>Sábado</span>
      </div>

      {productosVendidosPorDia.length === 0 ? (
        <div style={styles.emptyState}>
          No hay productos vendidos por día para mostrar
        </div>
      ) : (
        productosVendidosPorDia
          .filter((p) => {
            if (!productosPorDiaFiltros.texto) return true;
            const texto = productosPorDiaFiltros.texto.toLowerCase();
            return (
              String(p.producto || "").toLowerCase().includes(texto) ||
              String(p.categoria || "").toLowerCase().includes(texto)
            );
          })
          .map((p, index) => (
            <div key={index} style={styles.rowTablaProductosDia}>
              <span>{p.producto}</span>
              <span>{p.categoria}</span>
              <span>{p.domingo}</span>
              <span>{p.lunes}</span>
              <span>{p.martes}</span>
              <span>{p.miercoles}</span>
              <span>{p.jueves}</span>
              <span>{p.viernes}</span>
              <span>{p.sabado}</span>
            </div>
          ))
      )}
    </div>
  </div>
)}
       {vista === "productos" && (
  <>
    <div style={styles.pageHeader}>
      <div>
        <h1 style={styles.dashboardTitle}>Menu de la Cafetería</h1>
      </div>

      <div style={styles.headerActions}>
        {["SUPER_ADMIN","ADMIN","ENCARGADO_LOCAL","CAJERO"].includes(rolActual) && (
          <>
            <button type="button" style={styles.button} disabled={importandoMenu} onClick={()=>inputImportarMenuRef.current?.click()} title="Importar productos desde Excel/CSV">
              {importandoMenu ? "Importando..." : "Importar archivo"}
            </button>
            <input ref={inputImportarMenuRef} type="file" accept=".xlsx,.xls,.xlsb,.csv,.txt" onChange={importarArchivoMenu} style={{display:"none"}} />
          </>
        )}

        <button
          type="button"
          style={styles.secondaryButton}
          onClick={() => {
            setProductoDetalle(null);
            setProductoEditando(null);
            setProductoForm({
              nombre: "",
              codigo: "",
              precio: "",
              categoria: "",
              stock: "",
              imagen: "",
              activo: true,
            });
            setVista("productos");
            setMostrarFormularioProducto(true);
          }}
          title="Crear alimento"
        >
          Crear alimento
        </button>
      </div>
    </div>

    {productoDetalle && (
      <div style={{ ...styles.box, marginBottom: 20 }}>
        <div style={styles.pageHeaderSmall}>
          <h2 style={{ margin: 0 }}>Detalle del alimento</h2>

          <div style={{ display: "flex", gap: 10 }}>
            <button
              type="button"
              style={styles.outlineButton}
              onClick={() => {
                setProductoEditando(productoDetalle);
                setProductoForm({
                  nombre: productoDetalle.nombre || "",
                  codigo: productoDetalle.codigo || "",
                  precio: productoDetalle.precio ?? "",
                  categoria: productoDetalle.categoria || "",
                  stock: productoDetalle.stock ?? "",
                  imagen: productoDetalle.imagen || "",
                  activo: productoDetalle.activo !== false,
                });
                setMostrarFormularioProducto(true);
                setProductoDetalle(null);
              }}
            >
              Editar
            </button>

            <button
              type="button"
              style={styles.outlineButton}
              onClick={() => setProductoDetalle(null)}
            >
              Cerrar
            </button>
          </div>
        </div>

        <div style={styles.filtersGrid}>
          <div style={styles.filterField}>
            <label style={styles.label}>Nombre</label>
            <input
              type="text"
              value={productoDetalle.nombre || ""}
              style={styles.input}
              readOnly
            />
          </div>

          <div style={styles.filterField}>
            <label style={styles.label}>Código</label>
            <input
              type="text"
              value={productoDetalle.codigo || ""}
              style={styles.input}
              readOnly
            />
          </div>

          <div style={styles.filterField}>
            <label style={styles.label}>Precio</label>
            <input
              type="text"
              value={Number(productoDetalle.precio || 0).toFixed(2)}
              style={styles.input}
              readOnly
            />
          </div>

          <div style={styles.filterField}>
            <label style={styles.label}>Categoría</label>
            <input
              type="text"
              value={productoDetalle.categoria || ""}
              style={styles.input}
              readOnly
            />
          </div>

          <div style={styles.filterField}>
            <label style={styles.label}>Stock</label>
            <input
              type="text"
              value={String(productoDetalle.stock ?? "")}
              style={styles.input}
              readOnly
            />
          </div>

          <div style={styles.filterField}>
            <label style={styles.label}>Estado</label>
            <input
              type="text"
              value={productoDetalle.activo === false ? "Inactivo" : "Activo"}
              style={styles.input}
              readOnly
            />
          </div>
        </div>

        {!!productoDetalle.imagen && (
          <div style={{ marginTop: 16 }}>
            <label style={styles.label}>Imagen</label>
            <div style={{ marginTop: 8 }}>
              <img
                src={productoDetalle.imagen}
                alt={productoDetalle.nombre || "Producto"}
                style={{
                  width: 140,
                  height: 140,
                  objectFit: "cover",
                  borderRadius: 12,
                  border: "1px solid #d1d5db",
                }}
              />
            </div>
          </div>
        )}
      </div>
    )}

    {mostrarFormularioProducto && (
      <>
        <div
          onClick={() => {
            setMostrarFormularioProducto(false);
            setProductoEditando(null);
          }}
          style={{
            position:"fixed",
            inset:0,
            background:"rgba(15,23,42,0.28)",
            zIndex:1198,
          }}
        />
        <div
          style={{
            ...styles.box,
            position:"fixed",
            top:esPantallaCompacta?18:24,
            left:esPantallaCompacta?12:292,
            right:esPantallaCompacta?12:24,
            zIndex:1199,
            margin:0,
            maxHeight:"calc(100vh - 48px)",
            overflowY:"auto",
            boxShadow:"0 22px 60px rgba(15,23,42,0.28)",
            border:"1px solid #dbe3ee",
          }}
        >
        <div
          style={{
            ...styles.pageHeaderSmall,
            position:"sticky",
            top:0,
            zIndex:2,
            background:"#fff",
            paddingBottom:12,
            borderBottom:"1px solid #e5e7eb",
          }}
        >
          <h2 style={{ margin: 0 }}>
            {productoEditando ? "Editar alimento" : "Crear alimento"}
          </h2>

          <button
            type="button"
            style={styles.outlineButton}
            onClick={() => {
              setMostrarFormularioProducto(false);
              setProductoEditando(null);
              setProductoForm({
                nombre: "",
                codigo: "",
                precio: "",
                categoria: "",
                stock: "",
                imagen: "",
                activo: true,
              });
            }}
            title="Cerrar formulario"
          >
            Cerrar
          </button>
        </div>

        <form
          onSubmit={productoEditando ? actualizarProducto : crearProducto}
          style={styles.form}
        >
          <div style={styles.filtersGrid}>
            <div style={styles.filterField}>
              <label style={styles.label}>Nombre</label>
              <input
                type="text"
                value={productoForm.nombre}
                onChange={(e) =>
                  setProductoForm({ ...productoForm, nombre: e.target.value })
                }
                style={styles.input}
                required
              />
            </div>

            <div style={styles.filterField}>
              <label style={styles.label}>Código</label>
              <input
                type="text"
                value={productoForm.codigo}
                onChange={(e) =>
                  setProductoForm({ ...productoForm, codigo: e.target.value })
                }
                style={styles.input}
              />
            </div>

            <div style={styles.filterField}>
              <label style={styles.label}>Precio</label>
              <input
                type="number"
                step="0.01"
                value={productoForm.precio}
                onChange={(e) =>
                  setProductoForm({ ...productoForm, precio: e.target.value })
                }
                style={styles.input}
                required
              />
            </div>

            <div style={styles.filterField}>
              <label style={styles.label}>Categoría</label>
              <select
                value={productoForm.categoria}
                onChange={(e) =>
                  setProductoForm({
                    ...productoForm,
                    categoria: e.target.value,
                  })
                }
                style={styles.input}
              >
                <option value="">Selecciona una categoría</option>
                {[...new Set(
                  productos
                    .map((p) => p.categoria)
                    .filter(Boolean)
                )].map((categoria) => (
                  <option key={categoria} value={categoria}>
                    {categoria}
                  </option>
                ))}
              </select>
            </div>

            <div style={styles.filterField}>
              <label style={styles.label}>Stock inicial</label>
              <input
                type="number"
                value={productoForm.stock}
                onChange={(e) =>
                  setProductoForm({ ...productoForm, stock: e.target.value })
                }
                style={styles.input}
              />
            </div>
          </div>

          {["ADMIN","SUPER_ADMIN"].includes(rolActual) && (
            <div style={styles.filterField}>
              <label style={styles.label}>Imagen del producto</label>
              <div style={{display:"flex",gap:10,alignItems:"center",flexWrap:"wrap"}}>
                {productoForm.imagen ? <img src={productoForm.imagen} alt="Seleccionada" style={{width:72,height:72,objectFit:"cover",borderRadius:12,border:"1px solid #d1d5db"}} /> : null}
                <button
                  type="button"
                  style={styles.outlineButton}
                  onClick={()=>{
                    setVista("galeria_productos");
                    Promise.all([
                      cargarGaleriaProductos(),
                      cargarProductos(),
                    ]).catch((error)=>
                      console.error("Error cargando Galería de Productos:",error)
                    );
                  }}
                >
                  Elegir de la galería
                </button>
                {productoForm.imagen && <button type="button" style={styles.outlineButton} onClick={()=>setProductoForm({...productoForm,imagen:""})}>Sin imagen</button>}
              </div>
              <small style={{color:"#64748b"}}>La galería usa imágenes cuadradas. Las fotos cargadas admiten JPG, JPEG, PNG o WEBP, máximo 2 MB; recomendado 600 × 600 px.</small>
            </div>
          )}

          <div style={styles.filterButtons}>
            <button type="submit" style={styles.button}>
              {productoEditando ? "Actualizar alimento" : "Guardar alimento"}
            </button>
          </div>
        </form>
      </div>
      </>
    )}

    <div style={styles.box}>
      <div style={styles.pageHeaderSmall}>
        <input
          type="text"
          placeholder="Buscar"
          value={busquedaProductos}
          onChange={(e) => setBusquedaProductos(e.target.value)}
          style={styles.searchInput}
        />

        <div style={styles.headerActions}>
          <select
            value={filtroCategoriaProductos || ""}
            onChange={(e) => setFiltroCategoriaProductos(e.target.value)}
            style={styles.select}
          >
            <option value="">Todas las categorías</option>
            {[...new Set(
              productos
                .filter((p) => p.activo !== false)
                .map((p) => p.categoria)
                .filter(Boolean)
            )].map(
              (categoria) => (
                <option key={categoria} value={categoria}>
                  {categoria}
                </option>
              )
            )}
          </select>

          {["SUPER_ADMIN","ADMIN"].includes(rolActual) && (() => {
            const visibles = productos
              .filter((p) => p.activo !== false)
              .filter((p) => {
                const coincideTexto = String(p.nombre || "")
                  .toLowerCase()
                  .includes(busquedaProductos.toLowerCase());

                const coincideCategoria =
                  !filtroCategoriaProductos ||
                  String(p.categoria || "") === filtroCategoriaProductos;

                return coincideTexto && coincideCategoria;
              })
              .map((p) => Number(p.id));

            const todosMarcados =
              visibles.length > 0 &&
              visibles.every((id) =>
                productosMenuSeleccionadosBorrar.includes(id)
              );

            return (
              <>
                <button
                  type="button"
                  style={styles.outlineButton}
                  disabled={eliminandoProductosPrueba || visibles.length === 0}
                  onClick={() =>
                    setProductosMenuSeleccionadosBorrar((actual) => {
                      const actuales = new Set((actual || []).map(Number));

                      if (todosMarcados) {
                        visibles.forEach((id) => actuales.delete(id));
                      } else {
                        visibles.forEach((id) => actuales.add(id));
                      }

                      return Array.from(actuales);
                    })
                  }
                >
                  {todosMarcados ? "Quitar selección" : "Seleccionar todo"}
                </button>

                <button
                  type="button"
                  style={{
                    ...styles.deleteIconButton,
                    padding:"7px 9px",
                    minWidth:40,
                    fontSize:16,
                    lineHeight:1,
                  }}
                  disabled={
                    eliminandoProductosPrueba ||
                    productosMenuSeleccionadosBorrar.length === 0
                  }
                  onClick={eliminarProductosMenuSeleccionados}
                  title={`Eliminar ${productosMenuSeleccionadosBorrar.length} producto(s) seleccionado(s)`}
                  aria-label="Eliminar productos seleccionados del menú"
                >
                  🗑️ {productosMenuSeleccionadosBorrar.length}
                </button>
              </>
            );
          })()}

          <button
            type="button"
            style={styles.button}
            title="Exportar menú cafetería"
            onClick={() => {
              const filas = [
                [
                  "Nombre",
                  "Código",
                  "Precio",
                  "% impuestos",
                  "Precio final",
                  "Categoría",
                  "Estado",
                ],
                ...productos
                  .filter((p) => p.activo !== false)
                  .filter((p) => {
                    const coincideTexto = String(p.nombre || "")
                      .toLowerCase()
                      .includes(busquedaProductos.toLowerCase());

                    const coincideCategoria =
                      !filtroCategoriaProductos ||
                      String(p.categoria || "") === filtroCategoriaProductos;

                    return coincideTexto && coincideCategoria;
                  })
                  .map((p) => {
                    const impuesto = Number(p.impuesto || 0);
                    const precio = Number(p.precio || 0);
                    const precioFinal = precio + precio * (impuesto / 100);

                    return [
                      p.nombre || "",
                      p.codigo || "",
                      precio.toFixed(2),
                      impuesto.toFixed(2),
                      precioFinal.toFixed(2),
                      p.categoria || "",
                      p.activo === false ? "Inactivo" : "Activo",
                    ];
                  }),
              ];

              const csv = filas
                .map((fila) =>
                  fila
                    .map((valor) => `"${String(valor).replace(/"/g, '""')}"`)
                    .join(",")
                )
                .join("\n");

              const blob = new Blob([csv], {
                type: "text/csv;charset=utf-8;",
              });

              const url = URL.createObjectURL(blob);
              const link = document.createElement("a");
              link.href = url;
              link.download = "menu_cafeteria.csv";
              document.body.appendChild(link);
              link.click();
              document.body.removeChild(link);
              URL.revokeObjectURL(url);
            }}
          >
            Exportar Excel
          </button>
        </div>
      </div>

      <div style={styles.tableWrap}>
        <table style={styles.table}>
          <thead>
            <tr>
              {["SUPER_ADMIN","ADMIN"].includes(rolActual) && (
                <th style={styles.th}>Seleccionar</th>
              )}
              <th style={styles.th}>Nombre</th>
              <th style={styles.th}>Código</th>
              <th style={styles.th}>Precio</th>
              <th style={styles.th}>% impuestos</th>
              <th style={styles.th}>Precio final</th>
              <th style={styles.th}>Categoría</th>
              <th style={styles.th}>Acciones</th>
            </tr>

            <tr>
              {["SUPER_ADMIN","ADMIN"].includes(rolActual) && (
                <th style={styles.th}></th>
              )}
              <th style={styles.th}></th>
              <th style={styles.th}></th>
              <th style={styles.th}></th>
              <th style={styles.th}></th>
              <th style={styles.th}></th>
              <th style={styles.th}>
                <select
                  value={filtroCategoriaProductos || ""}
                  onChange={(e) => setFiltroCategoriaProductos(e.target.value)}
                  style={styles.select}
                >
                  <option value="">Seleccionar</option>
                  {[...new Set(
                    productos
                      .filter((p) => p.activo !== false)
                      .map((p) => p.categoria)
                      .filter(Boolean)
                  )].map(
                    (categoria) => (
                      <option key={categoria} value={categoria}>
                        {categoria}
                      </option>
                    )
                  )}
                </select>
              </th>
              <th style={styles.th}></th>
            </tr>
          </thead>

          <tbody>
            {productos
              .filter((p) => p.activo !== false)
              .filter((p) => {
                const coincideTexto = String(p.nombre || "")
                  .toLowerCase()
                  .includes(busquedaProductos.toLowerCase());

                const coincideCategoria =
                  !filtroCategoriaProductos ||
                  String(p.categoria || "") === filtroCategoriaProductos;

                return coincideTexto && coincideCategoria;
              })
              .map((producto) => {
                const precio = Number(producto.precio || 0);
                const impuesto = Number(producto.impuesto || 0);
                const precioFinal = precio + precio * (impuesto / 100);
                const estaInactivo = producto.activo === false;

                return (
                  <tr key={producto.id}>
                    {["SUPER_ADMIN","ADMIN"].includes(rolActual) && (
                      <td style={styles.td}>
                        <input
                          type="checkbox"
                          checked={productosMenuSeleccionadosBorrar.includes(
                            Number(producto.id)
                          )}
                          onChange={(e) =>
                            alternarSeleccionId(
                              setProductosMenuSeleccionadosBorrar,
                              producto.id,
                              e.target.checked
                            )
                          }
                          title={`Seleccionar ${producto.nombre}`}
                          onClick={(e) => e.stopPropagation()}
                        />
                      </td>
                    )}

                    <td style={styles.td}>
                      {producto.nombre}
                      {estaInactivo ? " 🔒" : ""}
                    </td>

                    <td style={styles.td}>{producto.codigo || ""}</td>
                    <td style={styles.td}>{precio.toFixed(4)}</td>
                    <td style={styles.td}>{impuesto.toFixed(4)}</td>
                    <td style={styles.td}>{precioFinal.toFixed(2)}</td>
                    <td style={styles.td}>
                      {producto.categoria || ""}
                      {estaInactivo ? " (Inactivo)" : ""}
                    </td>

                    <td style={styles.td}>
                      <div style={{ display: "flex", gap: 10 }}>
                        <button
                          type="button"
                          style={styles.smallDarkButton}
                          title="Ver detalle"
                          onClick={() => {
                            setProductoDetalle(producto);
                            setMostrarFormularioProducto(false);
                          }}
                        >
                          ◉
                        </button>

                        <button
                          type="button"
                          style={styles.editIconButton}
                          title="Editar producto"
                          onClick={() => {
                            setProductoDetalle(null);
                            setProductoEditando(producto);
                            setProductoForm({
                              nombre: producto.nombre || "",
                              codigo: producto.codigo || "",
                              precio: producto.precio ?? "",
                              categoria: producto.categoria || "",
                              stock: producto.stock ?? "",
                              imagen: producto.imagen || "",
                              activo: producto.activo !== false,
                            });
                            setVista("productos");
                            setMostrarFormularioProducto(true);
                          }}
                        >
                          ✎
                        </button>

                      {["SUPER_ADMIN","ADMIN"].includes(rolActual) && (
                        <button
                          type="button"
                          style={styles.deleteIconButton}
                          title={estaInactivo ? "Reactivar producto" : "Desactivar producto"}
                          onClick={() => {
                            if (estaInactivo) {
                              const confirmado = window.confirm(
                                `¿Deseas reactivar el producto ${producto.nombre}?`
                              );
                              if (!confirmado) return;

                              reactivarProducto(producto.id);
                              return;
                            }

                            const confirmado = window.confirm(
                              `¿Deseas desactivar el producto ${producto.nombre}?`
                            );
                            if (!confirmado) return;

                            desactivarProducto(producto.id);
                          }}
                        >
                          {estaInactivo ? "🔓" : "🗑"}
                        </button>
                      )}

                      </div>
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
    </div>
  </>
)}

       {vista === "alumnos" && (
  <AlumnosModulo
    styles={styles}
    filtroAlumnos={filtroAlumnos}
    setFiltroAlumnos={setFiltroAlumnos}
    cargarAlumnos={cargarAlumnos}
    alumnoDetalle={alumnoDetalle}
    obtenerCedulaAlumno={obtenerCedulaAlumno}
    formatearMoneda={formatearMoneda}
    setVista={setVista}
    setVistaVentasInterna={setVistaVentasInterna}
    setModoNuevaOrden={setModoNuevaOrden}
    setVentaItems={setVentaItems}
    setVentaForm={setVentaForm}
    setBusquedaUsuarioNuevaOrden={setBusquedaUsuarioNuevaOrden}
    setBusquedaProductoNuevaOrden={setBusquedaProductoNuevaOrden}
    setCodigoBarraNuevaOrden={setCodigoBarraNuevaOrden}
    setCategoriaNuevaOrden={setCategoriaNuevaOrden}
    setRecargaForm={setRecargaForm}
    iniciarEdicionAlumno={iniciarEdicionAlumno}
    setAlumnoDetalle={setAlumnoDetalle}
    setVistaAlumnoDetalle={setVistaAlumnoDetalle}
    vistaAlumnoDetalle={vistaAlumnoDetalle}
    historialVentasAlumno={historialVentasAlumno}
    historialConsumoAlumno={historialConsumoAlumno}
    setOrdenDetalleAlumno={setOrdenDetalleAlumno}
    ordenDetalleAlumno={ordenDetalleAlumno}
    historialRecargasAlumno={historialRecargasAlumno}
    editandoAlumnoId={editandoAlumnoId}
    actualizarAlumno={actualizarAlumno}
    crearAlumno={crearAlumno}
    alumnoForm={alumnoForm}
    setAlumnoForm={setAlumnoForm}
    limpiarFormularioAlumno={limpiarFormularioAlumno}
    alumnosFiltrados={alumnosFiltrados}
    eliminarAlumno={eliminarAlumno}
    restaurarAlumno={restaurarAlumno}
    API_URL={API_URL}
    obtenerInstitucionActivaId={obtenerInstitucionActivaId}
    setHistorialVentasAlumno={setHistorialVentasAlumno}
    setHistorialRecargasAlumno={setHistorialRecargasAlumno}
    setHistorialConsumoAlumno={setHistorialConsumoAlumno}
    cuentasBancarias={cuentasBancarias}
    cargarCuentasBancarias={cargarCuentasBancarias}
    cargarRecargas={cargarRecargas}
    rolActual={rolActual}
    descargarPlantillaAlumnos={descargarPlantillaAlumnos}
    importarAlumnosArchivo={importarAlumnosArchivo}
    inputImportarAlumnosRef={inputImportarAlumnosRef}
  />
)}


{vista === "padres" && (
  <PadresModulo
    API_URL={API_URL}
    token={localStorage.getItem("token")}
    institucionId={institucionActivaId}
    institucionNombre={institucionActiva?.nombre || "Institución"}
    alumnos={alumnos}
    cargarAlumnos={cargarAlumnos}
  />
)}

{vista === "productos_mas_vendidos" && (
  <ProductosMasVendidosModulo
    API_URL={API_URL}
    token={localStorage.getItem("token")}
    institucionId={institucionActivaId}
    institucionNombre={institucionActiva?.nombre || "Institución"}
  />
)}

{vista === "kardex_productos" && (
  <KardexModulo
    API_URL={API_URL}
    token={localStorage.getItem("token")}
    institucionId={institucionActivaId}
    institucionNombre={institucionActiva?.nombre || "Institución"}
    productos={productos}
  />
)}

{vista === "productos_forma_pago" && (
  <ProductosFormaPagoModulo
    API_URL={API_URL}
    token={localStorage.getItem("token")}
    institucionId={institucionActivaId}
    institucionNombre={institucionActiva?.nombre || "Institución"}
  />
)}

{vista === "profesores" && (
  <>
    {mostrarCruceRol && profesorDetalle && ["ADMIN","SUPER_ADMIN"].includes(rolActual) && (
      <div style={{position:"fixed",inset:0,zIndex:100001,background:"rgba(15,23,42,.70)",display:"flex",justifyContent:"center",alignItems:"center",padding:12}}>
        <div style={{background:"white",borderRadius:14,padding:22,width:"min(900px,98vw)",maxHeight:"94vh",overflowY:"auto"}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:14}}>
            <h3 style={{margin:0}}>Cruce con rol de pagos — {profesorDetalle.nombres} {profesorDetalle.apellidos}</h3>
            <button type="button" style={styles.outlineButton} disabled={guardandoCruceRol}
              onClick={()=>setMostrarCruceRol(false)}>Cerrar</button>
          </div>
          <p style={{color:"#475569"}}>Solo registra descuentos de nómina que YA se realizaron. No crea ventas, no recibe efectivo ni altera saldos a favor.</p>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(220px,1fr))",gap:12}}>
            <label>Fecha de corte (inclusive)
              <input type="date" style={styles.input} value={fechaCorteCruceRol}
                onChange={e=>{setFechaCorteCruceRol(e.target.value);setConsumosCruceRol([]);setSeleccionCruceRol([]);}}/>
            </label>
            <label>Forma de conciliación
              <select style={styles.input} value="ROL_DE_PAGOS" disabled>
                <option value="ROL_DE_PAGOS">Descuento en rol de pagos</option>
              </select>
            </label>
            <label>Referencia del rol o comprobante *
              <input style={styles.input} maxLength={100} value={referenciaCruceRol}
                onChange={e=>setReferenciaCruceRol(e.target.value)} placeholder="Ej. NOMINA-OCT-2026"/>
            </label>
          </div>
          <label style={{display:"block",marginTop:12}}>Observación administrativa
            <input style={styles.input} maxLength={500} value={observacionCruceRol}
              onChange={e=>setObservacionCruceRol(e.target.value)} placeholder="Descuento ya realizado en nómina"/>
          </label>
          <button type="button" style={{...styles.secondaryButton,marginTop:12}}
            disabled={cargandoCruceRol||guardandoCruceRol} onClick={consultarCruceRol}>
            {cargandoCruceRol?"Consultando...":"Buscar consumos pendientes hasta la fecha"}
          </button>
          <div style={{maxHeight:320,overflowY:"auto",marginTop:14}}>
            <table style={styles.table}>
              <thead><tr>
                <th style={styles.th}><input type="checkbox" aria-label="Seleccionar todas las órdenes mostradas"
                  checked={consumosCruceRol.length>0 && seleccionCruceRol.length===consumosCruceRol.length}
                  onChange={e=>setSeleccionCruceRol(e.target.checked?consumosCruceRol.map(x=>Number(x.id)):[])}/></th>
                <th style={styles.th}>Fecha de compra</th><th style={styles.th}>Orden</th>
                <th style={styles.th}>Comercio</th><th style={styles.th}>Pendiente</th>
              </tr></thead>
              <tbody>{consumosCruceRol.map(x=>(
                <tr key={x.id}>
                  <td style={styles.td}><input type="checkbox" checked={seleccionCruceRol.includes(Number(x.id))}
                    onChange={e=>setSeleccionCruceRol(prev=>e.target.checked?[...prev,Number(x.id)]:prev.filter(y=>y!==Number(x.id)))}/></td>
                  <td style={styles.td}>{String(x.fecha_ecuador||"").slice(0,10)}</td>
                  <td style={styles.td}>{x.venta_id?`#${x.venta_id}`:`Movimiento #${x.id}`}</td>
                  <td style={styles.td}>{x.comercio||"-"}</td>
                  <td style={styles.td}>{formatearMoneda(x.saldo_pendiente)}</td>
                </tr>
              ))}</tbody>
            </table>
            {!consumosCruceRol.length && <p style={{color:"#64748b"}}>Selecciona una fecha y consulta. Solo aparecerán consumos con saldo pendiente.</p>}
          </div>
          <div style={{display:"flex",justifyContent:"space-between",gap:12,flexWrap:"wrap",marginTop:18,alignItems:"center"}}>
            <strong>Total seleccionado: {formatearMoneda(consumosCruceRol.filter(x=>seleccionCruceRol.includes(Number(x.id))).reduce((s,x)=>s+Number(x.saldo_pendiente||0),0))}</strong>
            <button type="button" style={styles.button} disabled={guardandoCruceRol||!seleccionCruceRol.length||!referenciaCruceRol.trim()}
              onClick={confirmarCruceRol}>{guardandoCruceRol?"Registrando...":"Confirmar cruce de órdenes seleccionadas"}</button>
          </div>
        </div>
      </div>
    )}
    {mostrarModalRecargaProfesor && profesorDetalle && (
      <div
        style={{
          position: "fixed",
          inset: 0,
          background: "rgba(15, 23, 42, 0.62)",
          zIndex: 99999,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 18,
        }}
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) {
            cerrarModalRecargaProfesor();
          }
        }}
      >
        <div
          style={{
            width: "min(780px, 96vw)",
            maxHeight: "92vh",
            overflowY: "auto",
            background: "#ffffff",
            borderRadius: 18,
            padding: "28px 32px",
            boxShadow: "0 24px 70px rgba(15, 23, 42, 0.35)",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-start",
              gap: 16,
              marginBottom: 24,
            }}
          >
            <div>
              <h3 style={{ margin: 0, fontSize: 25, color: "#172033" }}>
                Recarga / pago de saldo
              </h3>
              <div style={{ marginTop: 8, color: "#334155" }}>
                {`${profesorDetalle.nombres || ""} ${
                  profesorDetalle.apellidos || ""
                }`.trim()}
              </div>
            </div>

            <button
              type="button"
              onClick={cerrarModalRecargaProfesor}
              disabled={guardandoRecargaProfesor}
              style={{
                border: "none",
                background: "transparent",
                fontSize: 34,
                lineHeight: 1,
                color: "#64748b",
                cursor: "pointer",
              }}
            >
              ×
            </button>
          </div>

          <form onSubmit={registrarRecargaProfesor}>
            <label
              style={{
                display: "block",
                fontWeight: 800,
                color: "#334155",
                fontSize: 17,
                marginBottom: 8,
              }}
            >
              Valor de recarga / pago *
            </label>
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={recargaProfesorForm.monto}
              onChange={(e) =>
                setRecargaProfesorForm((prev) => ({
                  ...prev,
                  monto: e.target.value,
                }))
              }
              placeholder="0.00"
              autoFocus
              required
              style={{
                width: "100%",
                height: 56,
                border: "2px solid #172033",
                borderRadius: 12,
                padding: "0 16px",
                fontSize: 20,
                boxSizing: "border-box",
                outline: "none",
              }}
            />

            <label
              style={{
                display: "block",
                fontWeight: 800,
                color: "#475569",
                fontSize: 18,
                marginTop: 24,
                marginBottom: 8,
              }}
            >
              Forma de pago / conciliación
            </label>
            <select
              value={recargaProfesorForm.metodo_pago}
              onChange={(e) =>
                setRecargaProfesorForm((prev) => ({
                  ...prev,
                  metodo_pago: e.target.value,
                  fecha_transferencia: "",
                  numero_comprobante: "",
                }))
              }
              style={{
                width: "100%",
                height: 54,
                border: "1px solid #cbd5e1",
                borderRadius: 10,
                padding: "0 14px",
                fontSize: 16,
                background: "#ffffff",
                boxSizing: "border-box",
              }}
            >
              <option value="EFECTIVO">Efectivo</option>
              <option value="TRANSFERENCIA">Transferencia</option>
              {["ADMIN", "SUPER_ADMIN"].includes(rolActual) && (
                <option value="ROL_DE_PAGOS">Rol de pagos</option>
              )}
            </select>

            {recargaProfesorForm.metodo_pago === "ROL_DE_PAGOS" && (
              <div
                style={{
                  marginTop: 14,
                  padding: 12,
                  borderRadius: 10,
                  background: "#fff7ed",
                  color: "#9a3412",
                  fontWeight: 700,
                }}
              >
                Se aplicará únicamente a la cuenta por pagar. No genera saldo a
                favor, no crea otra venta y no modifica Stock.
              </div>
            )}

            {recargaProfesorForm.metodo_pago === "TRANSFERENCIA" && (
              <>                <label
                  style={{
                    display: "block",
                    fontWeight: 800,
                    color: "#334155",
                    fontSize: 17,
                    marginTop: 22,
                    marginBottom: 8,
                  }}
                >
                  Fecha en que realizó la transferencia *
                </label>
                <input
                  type="date"
                  value={recargaProfesorForm.fecha_transferencia}
                  onChange={(e) =>
                    setRecargaProfesorForm((prev) => ({
                      ...prev,
                      fecha_transferencia: e.target.value,
                    }))
                  }
                  required
                  style={{
                    width: "100%",
                    height: 54,
                    border: "1px solid #cbd5e1",
                    borderRadius: 10,
                    padding: "0 14px",
                    fontSize: 16,
                    background: "#ffffff",
                    boxSizing: "border-box",
                  }}
                />

                <label
                  style={{
                    display: "block",
                    fontWeight: 800,
                    color: "#334155",
                    fontSize: 17,
                    marginTop: 20,
                    marginBottom: 8,
                  }}
                >
                  Número de comprobante *
                </label>
                <input
                  type="text"
                  value={recargaProfesorForm.numero_comprobante}
                  onChange={(e) =>
                    setRecargaProfesorForm((prev) => ({
                      ...prev,
                      numero_comprobante: e.target.value,
                    }))
                  }
                  placeholder="Número de documento"
                  required
                  style={{
                    width: "100%",
                    height: 54,
                    border: "1px solid #cbd5e1",
                    borderRadius: 10,
                    padding: "0 14px",
                    fontSize: 16,
                    boxSizing: "border-box",
                  }}
                />
              </>
            )}

            <label
              style={{
                display: "block",
                fontWeight: 800,
                color: "#334155",
                fontSize: 17,
                marginTop: 22,
                marginBottom: 8,
              }}
            >
              Observación
            </label>
            <input
              type="text"
              value={recargaProfesorForm.observacion}
              onChange={(e) =>
                setRecargaProfesorForm((prev) => ({
                  ...prev,
                  observacion: e.target.value,
                }))
              }
              placeholder="Observación opcional"
              style={{
                width: "100%",
                height: 54,
                border: "1px solid #cbd5e1",
                borderRadius: 10,
                padding: "0 14px",
                fontSize: 16,
                boxSizing: "border-box",
              }}
            />

            <div style={{ textAlign: "center", marginTop: 26 }}>
              <button
                type="submit"
                disabled={guardandoRecargaProfesor}
                style={{
                  minWidth: 245,
                  border: "none",
                  borderRadius: 10,
                  padding: "15px 24px",
                  background: "#2929bd",
                  color: "#ffffff",
                  fontSize: 18,
                  fontWeight: 900,
                  cursor: guardandoRecargaProfesor
                    ? "not-allowed"
                    : "pointer",
                  opacity: guardandoRecargaProfesor ? 0.7 : 1,
                }}
              >
                {guardandoRecargaProfesor
                  ? "Procesando..."
                  : recargaProfesorForm.metodo_pago === "ROL_DE_PAGOS"
                  ? "Cruzar por rol de pagos"
                  : "Realizar recarga / pago"}
              </button>
            </div>

            <p
              style={{
                margin: "22px 0 0",
                textAlign: "center",
                color: "#64748b",
              }}
            >
              En efectivo o transferencia, cualquier excedente queda como saldo a favor. En rol de pagos, solo se cruza la cuenta pendiente y no se genera excedente.
            </p>
          </form>
        </div>
      </div>
    )}

    <div style={styles.pageHeader}>
      <div>
        <h1 style={styles.dashboardTitle}>Profesores</h1>
        <p style={styles.dashboardSubtitle}>
          Gestión de profesores y cuentas por pagar
        </p>
      </div>

      <div style={styles.headerActions}>
        {profesorDetalle ? (
          <button
            type="button"
            style={styles.outlineButton}
            onClick={() => {
              setProfesorDetalle(null);
              setVistaProfesorDetalle("ordenes");
              setBusquedaProfesores("");
              setMostrarFiltroProfesores(false);
              limpiarFormularioProfesor();
            }}
          >
            ← Regresar al listado de profesores
          </button>
        ) : (
          <>
            <button
              type="button"
              style={
                vistaProfesoresInterna === "profesores"
                  ? styles.ventasTabActive
                  : styles.ventasTab
              }
              onClick={() => setVistaProfesoresInterna("profesores")}
            >
              Profesores
            </button>

            {puedeConsultarCuentasProfesores && <button
              type="button"
              style={
                vistaProfesoresInterna === "creditos"
                  ? styles.ventasTabActive
                  : styles.ventasTab
              }
              onClick={async () => {
                setVistaProfesoresInterna("creditos");
                await cargarCreditosProfesores();
              }}
            >
              Cuentas por pagar
            </button>}
          </>
        )}
      </div>
    </div>

    {vistaProfesoresInterna === "profesores" && !profesorDetalle && (
      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        {mostrarFormularioProfesor && (
        <div style={{ ...styles.box, width: "100%" }}>
          <div style={styles.pageHeaderSmall}>
            <h3 style={{ margin: 0 }}>
              {editandoProfesorId ? "Editar profesor" : "Nuevo profesor"}
            </h3>

            <button
              type="button"
              style={styles.cancelButton}
              onClick={() => {
                limpiarFormularioProfesor();
                setMostrarFormularioProfesor(false);
              }}
            >
              Cerrar ✕
            </button>
          </div>

          <form
            onSubmit={guardarProfesor}
            style={{
              ...styles.form,
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
              gap: 14,
            }}
          >
            <input
              type="text"
              placeholder="Cédula / RUC"
              value={profesorForm.cedula}
              onChange={(e) =>
                setProfesorForm({ ...profesorForm, cedula: e.target.value })
              }
              style={styles.input}
              required
            />

            <input
              type="text"
              placeholder="Nombres"
              value={profesorForm.nombres}
              onChange={(e) =>
                setProfesorForm({ ...profesorForm, nombres: e.target.value })
              }
              style={styles.input}
              required
            />

            <input
              type="text"
              placeholder="Apellidos"
              value={profesorForm.apellidos}
              onChange={(e) =>
                setProfesorForm({ ...profesorForm, apellidos: e.target.value })
              }
              style={styles.input}
              required
            />

            <input
              type="email"
              placeholder="Email"
              value={profesorForm.email}
              onChange={(e) =>
                setProfesorForm({ ...profesorForm, email: e.target.value })
              }
              style={styles.input}
            />

            <input
              type="text"
              placeholder="Código"
              value={profesorForm.codigo}
              onChange={(e) =>
                setProfesorForm({ ...profesorForm, codigo: e.target.value })
              }
              style={styles.input}
            />

            <input
              type="text"
              placeholder="Teléfono"
              value={profesorForm.telefono}
              onChange={(e) =>
                setProfesorForm({ ...profesorForm, telefono: e.target.value })
              }
              style={styles.input}
            />

            <button type="submit" style={{ ...styles.button, minHeight: 48 }}>
              {editandoProfesorId ? "Actualizar profesor" : "Guardar profesor"}
            </button>

            <button
              type="button"
              style={styles.cancelButton}
              onClick={() => {
                limpiarFormularioProfesor();
                setMostrarFormularioProfesor(false);
              }}
            >
              Cancelar
            </button>
          </form>
        </div>
        )}

        <div style={{ ...styles.box, width: "100%" }}>
          <div style={styles.pageHeaderSmall}>
            <h3 style={{ margin: 0 }}>Lista de profesores</h3>

            <div style={styles.headerActions}>
              <button
                type="button"
                style={styles.button}
                onClick={() => {
                  limpiarFormularioProfesor();
                  setMostrarFormularioProfesor(true);
                }}
              >
                + Nuevo profesor
              </button>

              <input
                ref={inputImportarProfesoresRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={importarProfesoresArchivo}
                style={{ display: "none" }}
              />

              <button
                type="button"
                style={styles.secondaryButton}
                onClick={descargarPlantillaProfesores}
              >
                Descargar plantilla
              </button>

              <button
                type="button"
                style={styles.secondaryButton}
                onClick={() => inputImportarProfesoresRef.current?.click()}
              >
                Importar Excel
              </button>

              <button
                type="button"
                style={styles.outlineButton}
                onClick={() => {
                  setMostrarFiltroProfesores((prev) => !prev);
                  if (mostrarFiltroProfesores) {
                    setBusquedaProfesores("");
                  }
                }}
              >
                {mostrarFiltroProfesores ? "Cerrar filtro" : "Filtrar profesor"}
              </button>

              {mostrarFiltroProfesores && (
                <input
                  type="text"
                  value={busquedaProfesores}
                  onChange={(e) => setBusquedaProfesores(e.target.value)}
                  placeholder="Nombres, apellidos o cédula"
                  style={{ ...styles.input, minWidth: 260, margin: 0 }}
                  autoFocus
                />
              )}

              <button
                type="button"
                style={styles.secondaryButton}
                onClick={exportarProfesoresExcel}
              >
                Exportar Excel
              </button>

              <button
                type="button"
                style={styles.outlineButton}
                onClick={exportarProfesoresPdf}
              >
                Exportar PDF
              </button>
            </div>
          </div>

          {profesoresFiltrados.length === 0 ? (
            <p>No hay profesores para este filtro.</p>
          ) : (
            <div style={styles.tableWrap}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>ID</th>
                    <th style={styles.th}>Nombre</th>
                    <th style={styles.th}>Apellido</th>
                    <th style={styles.th}>Es profesor</th>
                    <th style={styles.th}>Cédula/Ruc</th>
                    <th style={styles.th}>Email</th>
                    <th style={styles.th}>Código</th>
                    <th style={styles.th}>Saldo a favor</th>
                    <th style={styles.th}>Cuentas por pagar</th>
                    <th style={styles.th}>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {profesoresFiltrados.map((p) => {
                      const activo = p.activo !== false;

                      return (
                        <tr key={p.id}>
                          <td style={styles.td}>{p.id || "-"}</td>
                          <td style={styles.td}>{p.nombres || "-"}</td>
                          <td style={styles.td}>{p.apellidos || "-"}</td>
                          <td style={styles.td}>{p.es_profesor ? "Sí" : "No"}</td>
                          <td style={styles.td}>{p.cedula || "-"}</td>
                          <td style={styles.td}>{p.email || "-"}</td>
                          <td style={styles.td}>{p.codigo || "-"}</td>
                          <td style={styles.td}>
                            {formatearMoneda(p.saldo_a_favor ?? p.saldo ?? 0)}
                          </td>
                          <td style={styles.td}>
                            {formatearMoneda(p.cuentas_por_pagar ?? p.credito_utilizado ?? 0)}
                          </td>
                          <td style={styles.td}>
                            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                              <button
                                type="button"
                                style={styles.smallDarkButton}
                                onClick={() => {
                                  setProfesorDetalle(p);
                                  setVistaProfesorDetalle("ordenes");
                                  setOrdenesProfesorSeleccionadasBorrar([]);
                                  setHistorialAnteriorProfesor([]);
                                  setMensajeHistorialAnteriorProfesor("");
                                }}
                                title="Ver"
                              >
                                👁
                              </button>

                              <button
                                type="button"
                                style={styles.editIconButton}
                                onClick={() => {
                                  setEditandoProfesorId(p.id);
                                  setMostrarFormularioProfesor(true);
                                  setProfesorForm({
                                    cedula: p.cedula || "",
                                    nombres: p.nombres || "",
                                    apellidos: p.apellidos || "",
                                    email: p.email || "",
                                    codigo: p.codigo || "",
                                    telefono: p.telefono || "",
                                    saldo: p.credito || p.saldo || "",
                                    es_profesor: p.es_profesor !== false,
                                  });
                                }}
                                title="Editar"
                              >
                                ✏️
                              </button>

                              <button
                                type="button"
                                style={styles.moveIconButton}
                                onClick={() =>
                                  alert(
                                    `Notificación de saldo bajo para ${p.nombres || ""} ${p.apellidos || ""} aún no implementada.`
                                  )
                                }
                                title="Saldo bajo"
                              >
                                📨
                              </button>

                              <button
                                type="button"
                                style={
                                  activo
                                    ? styles.deleteIconButton
                                    : styles.disabledIconButton
                                }
                                onClick={() =>
                                  activo && desactivarProfesor(p)
                                }
                                disabled={!activo}
                                title="Eliminar"
                              >
                                🗑️
                              </button>

                              {!activo && (
                                <button
                                  type="button"
                                  style={styles.restoreIconButton}
                                  onClick={() => reactivarProfesor(p)}
                                  title="Restaurar"
                                >
                                  ↩️
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    )}

    {vistaProfesoresInterna === "profesores" && profesorDetalle && (() => {
      const ordenesProfesor = ventasEnriquecidas.filter(
        (venta) =>
          Number(venta.profesor_id) === Number(profesorDetalle.id)
      );
      const totalPagadasProfesor = ordenesProfesor
        .filter(
          (venta) =>
            String(venta.estado || "PAGADA").toUpperCase() !==
            "PENDIENTE"
        )
        .reduce(
          (acumulado, venta) =>
            acumulado + Number(venta.total || 0),
          0
        );
      const totalPendientesProfesor = ordenesProfesor
        .filter(
          (venta) =>
            String(venta.estado || "").toUpperCase() ===
            "PENDIENTE"
        )
        .reduce(
          (acumulado, venta) =>
            acumulado + Number(venta.total || 0),
          0
        );

      return (
      <div
        style={{
          background: "#ffffff",
          borderRadius: 18,
          overflow: "hidden",
          boxShadow: "0 10px 30px rgba(15, 23, 42, 0.10)",
          border: "1px solid #e5e7eb",
        }}
      >
        <div
          style={{
            background: "linear-gradient(135deg, #1e2bb8 0%, #3036c8 100%)",
            color: "#ffffff",
            padding: "22px 28px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 18,
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <button
              type="button"
              onClick={() => setProfesorDetalle(null)}
              style={{
                border: "none",
                background: "transparent",
                color: "#ff9a45",
                fontSize: 34,
                fontWeight: 900,
                cursor: "pointer",
                lineHeight: 1,
              }}
              title="Regresar a profesores"
            >
              ‹
            </button>

            <div
              style={{
                width: 78,
                height: 78,
                borderRadius: "50%",
                background: "#ffffff",
                color: "#2435bd",
                border: "3px solid #ff8a45",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 30,
                fontWeight: 900,
              }}
            >
              {(profesorDetalle.nombres || "P").charAt(0).toUpperCase()}
            </div>

            <div>
              <h2 style={{ margin: 0, fontSize: 28, fontWeight: 900 }}>
                {`${profesorDetalle.nombres || ""} ${profesorDetalle.apellidos || ""}`.trim() || "Profesor"}
              </h2>
              <div style={{ display: "flex", gap: 10, marginTop: 10, flexWrap: "wrap" }}>
                <span
                  style={{
                    background: "#dbe7ff",
                    color: "#2435bd",
                    padding: "8px 18px",
                    borderRadius: 14,
                    fontWeight: 700,
                  }}
                >
                  Profesor
                </span>
                <span
                  style={{
                    background: profesorDetalle.activo !== false ? "#dcfce7" : "#fee2e2",
                    color: profesorDetalle.activo !== false ? "#166534" : "#991b1b",
                    padding: "8px 18px",
                    borderRadius: 14,
                    fontWeight: 700,
                  }}
                >
                  {profesorDetalle.activo !== false ? "Activo" : "Inactivo"}
                </span>
                {esAdminCuentasProfesores && (() => {
                  const comprasPorPagarActivas =
                    profesorDetalle.registrar_compras_por_pagar === true ||
                    profesorDetalle.compras_por_pagar_habilitadas === true;

                  const actualizarComprasPorPagar = async (habilitado) => {
                    try {
                      const token = localStorage.getItem("token");
                      const institucionId = obtenerInstitucionActivaId();

                      const res = await fetch(
                        `${API_URL}/api/profesores/${profesorDetalle.id}/compras-por-pagar`,
                        {
                          method: "PATCH",
                          headers: {
                            "Content-Type": "application/json",
                            Authorization: `Bearer ${token}`,
                          },
                          body: JSON.stringify({
                            institucion_id: Number(institucionId),
                            habilitado: habilitado === true,
                          }),
                        }
                      );

                      const data = await res.json();

                      if (!res.ok) {
                        throw new Error(
                          data.message ||
                          "No se pudo actualizar Registrar compras por pagar"
                        );
                      }

                      setProfesorDetalle(data.profesor);
                      setProfesores((prev) =>
                        prev.map((p) =>
                          Number(p.id) === Number(data.profesor.id)
                            ? data.profesor
                            : p
                        )
                      );
                    } catch (error) {
                      alert(
                        error.message ||
                        "No se pudo actualizar Registrar compras por pagar"
                      );
                    }
                  };

                  return (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        flexWrap: "wrap",
                      }}
                    >
                      <span
                        style={{
                          fontWeight: 800,
                          color: "#ffffff",
                          marginLeft: 2,
                        }}
                      >
                        Registrar compras por pagar:
                      </span>

                      <button
                        type="button"
                        onClick={() => actualizarComprasPorPagar(true)}
                        style={{
                          border: "2px solid #ffffff",
                          background: comprasPorPagarActivas
                            ? "#16a34a"
                            : "#ffffff",
                          color: comprasPorPagarActivas
                            ? "#ffffff"
                            : "#166534",
                          padding: "7px 13px",
                          borderRadius: 12,
                          fontWeight: 900,
                          cursor: "pointer",
                        }}
                        title="Permitir compras por pagar"
                      >
                        SÍ
                      </button>

                      <button
                        type="button"
                        onClick={() => actualizarComprasPorPagar(false)}
                        style={{
                          border: "2px solid #ffffff",
                          background: !comprasPorPagarActivas
                            ? "#dc2626"
                            : "#ffffff",
                          color: !comprasPorPagarActivas
                            ? "#ffffff"
                            : "#991b1b",
                          padding: "7px 13px",
                          borderRadius: 12,
                          fontWeight: 900,
                          cursor: "pointer",
                        }}
                        title="Bloquear compras por pagar"
                      >
                        NO
                      </button>
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            {puedeConsultarCuentasProfesores && <button
              type="button"
              style={{ ...styles.outlineButton, background: "#ffffff", color: "#2435bd" }}
              onClick={async () => {
                setVistaProfesorDetalle("creditos");
                setModoCuentasProfesor("pendientes");
                await cargarCreditosProfesores(profesorDetalle.id);
              }}
            >
              Historial cuentas por pagar
            </button>}
            <button
              type="button"
              style={{ ...styles.outlineButton, background: "#ffffff", color: "#2435bd" }}
              onClick={() => {
                setEditandoProfesorId(profesorDetalle.id);
                setMostrarFormularioProfesor(true);
                setProfesorForm({
                  cedula: profesorDetalle.cedula || "",
                  nombres: profesorDetalle.nombres || "",
                  apellidos: profesorDetalle.apellidos || "",
                  email: profesorDetalle.email || "",
                  codigo: profesorDetalle.codigo || "",
                  telefono: profesorDetalle.telefono || "",
                  saldo: profesorDetalle.credito || profesorDetalle.saldo || "",
                  es_profesor: profesorDetalle.es_profesor !== false,
                });
                setProfesorDetalle(null);
              }}
            >
              Editar perfil
            </button>
            <button
              type="button"
              style={{
                border: "none",
                background: "#ff8548",
                color: "#ffffff",
                padding: "12px 22px",
                borderRadius: 10,
                fontWeight: 800,
                cursor: "pointer",
              }}
              onClick={() => {
                setVista("ventas");
                setVistaVentasInterna("registrar");
                setModoNuevaOrden("consumidor_final");
                setTipoUsuarioNuevaOrden("PROFESOR");
                setVentaItems([]);
                setVentaForm({
                  alumno_id: "",
                  profesor_id: String(profesorDetalle.id),
                  metodo_pago: "CREDITO_PROFESOR",
                  observacion: "",
                });
                setBusquedaUsuarioNuevaOrden(
                  `${profesorDetalle.nombres || ""} ${profesorDetalle.apellidos || ""}`.trim()
                );
                setBusquedaProductoNuevaOrden("");
                setCodigoBarraNuevaOrden("");
                setCategoriaNuevaOrden("TODOS");
              }}
            >
              Crear orden +
            </button>
          </div>
        </div>

        <div style={{ padding: 28 }}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
              gap: 22,
              alignItems: "stretch",
            }}
          >
            <div style={{ padding: 22, lineHeight: 2.05 }}>
              <div><strong>Teléfono:</strong> {profesorDetalle.telefono || "-"}</div>
              <div><strong>Email:</strong> {profesorDetalle.email || "-"}</div>
              <div><strong>Cédula:</strong> {profesorDetalle.cedula || "-"}</div>
              <div><strong>ID:</strong> {profesorDetalle.id || "-"}</div>
            </div>

            <div
              style={{
                padding: 24,
                borderRadius: 14,
                background: "#ffffff",
                boxShadow: "0 5px 18px rgba(15, 23, 42, 0.10)",
                lineHeight: 2.05,
              }}
            >
              <div><strong>Institución:</strong> {institucionActiva?.nombre || "-"}</div>
              <div><strong>Código:</strong> {profesorDetalle.codigo || "-"}</div>
              <div><strong>Es profesor:</strong> {profesorDetalle.es_profesor !== false ? "Sí" : "No"}</div>
              <div>
                <strong>Registrar compras por pagar:</strong>{" "}
                <span style={{ fontWeight: 900, color: profesorDetalle.registrar_compras_por_pagar === true || profesorDetalle.compras_por_pagar_habilitadas === true ? "#166534" : "#991b1b" }}>
                  {profesorDetalle.registrar_compras_por_pagar === true || profesorDetalle.compras_por_pagar_habilitadas === true ? "SÍ" : "NO"}
                </span>
              </div>
            </div>

            <div
              style={{
                padding: 22,
                borderRadius: 14,
                background: "#ffffff",
                boxShadow: "0 5px 18px rgba(15, 23, 42, 0.10)",
                textAlign: "center",
              }}
            >
              <div
                style={{
                  background: "#d9f7ea",
                  borderRadius: 12,
                  padding: 18,
                  fontWeight: 800,
                }}
              >
                <div style={{ fontSize: 17 }}>Cuentas por pagar:</div>
                {puedeConsultarCuentasProfesores ? (
                  <div style={{ fontSize: 34, marginTop: 4 }}>
                    {formatearMoneda(profesorDetalle.cuentas_por_pagar ?? profesorDetalle.credito_utilizado ?? 0)}
                  </div>
                ) : (
                  <div style={{ fontSize: 13, marginTop: 8 }}>
                    Detalle disponible para administración
                  </div>
                )}
              </div>
              <button
                type="button"
                style={{ ...styles.button, width: "100%", marginTop: 18 }}
                onClick={abrirModalRecargaProfesor}
                disabled={guardandoRecargaProfesor}
              >
                Recargar / Registrar pago
              </button>
              {["ADMIN", "SUPER_ADMIN"].includes(rolActual) && (
                <button type="button" style={{...styles.outlineButton,width:"100%",marginTop:9}}
                  onClick={abrirCruceRol}>
                  Cruce con rol de pagos
                </button>
              )}
            </div>

            <div
              style={{
                padding: 22,
                borderRadius: 14,
                background: "#ffffff",
                boxShadow: "0 5px 18px rgba(15, 23, 42, 0.10)",
                textAlign: "center",
              }}
            >
              <div
                style={{
                  background: "#e8f1ff",
                  borderRadius: 12,
                  padding: 18,
                  fontWeight: 800,
                }}
              >
                <div style={{ fontSize: 17 }}>Saldo a favor:</div>
                <div style={{ fontSize: 34, marginTop: 4, color: "#1d4ed8" }}>
                  {formatearMoneda(
                    profesorDetalle.saldo_a_favor ??
                      profesorDetalle.saldo ??
                      0
                  )}
                </div>
              </div>

              <div
                style={{
                  marginTop: 18,
                  minHeight: 44,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#64748b",
                  fontSize: 13,
                  fontWeight: 700,
                  lineHeight: 1.35,
                }}
              >
                Disponible después de cubrir cuentas por pagar.
              </div>
            </div>
          </div>

          <div style={{ marginTop: 28 }}>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {[
                ["ordenes", "Órdenes"],
                ["historial_anterior", "Historial anterior"],
                ["recargas", "Recargas"],
                ["dispositivos", "Dispositivos"],
                ...(puedeConsultarCuentasProfesores ? [["creditos", "Cuentas por pagar"]] : []),
              ].map(([clave, texto]) => (
                <button
                  key={clave}
                  type="button"
                  onClick={async () => {
                    setVistaProfesorDetalle(clave);

                    if (
                      (clave === "creditos" ||
                        clave === "recargas") &&
                      profesorDetalle?.id
                    ) {
                      await cargarCreditosProfesores(
                        profesorDetalle.id
                      );
                    }

                    if (
                      clave === "historial_anterior" &&
                      profesorDetalle?.id
                    ) {
                      await cargarHistorialAnteriorProfesor(profesorDetalle);
                    }
                  }}
                  style={{
                    border: "2px solid #ff8548",
                    background: vistaProfesorDetalle === clave ? "#ff8548" : "#ffffff",
                    color: vistaProfesorDetalle === clave ? "#ffffff" : "#ff5b24",
                    padding: "12px 28px",
                    borderRadius: "10px 10px 0 0",
                    fontWeight: 800,
                    cursor: "pointer",
                  }}
                >
                  {texto}
                </button>
              ))}
            </div>

            <div
              style={{
                border: "1px solid #e5e7eb",
                borderRadius: "0 14px 14px 14px",
                padding: 24,
                minHeight: 220,
                background: "#ffffff",
              }}
            >
              {vistaProfesorDetalle === "ordenes" && (
                <>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      gap: 16,
                      flexWrap: "wrap",
                    }}
                  >
                    <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
                      <div
                        style={{
                          padding: "16px 24px",
                          border: "1px solid #e5e7eb",
                          borderRadius: 12,
                        }}
                      >
                        <div>Total pagadas</div>
                        <strong style={{ fontSize: 28 }}>
                          {formatearMoneda(totalPagadasProfesor)}
                        </strong>
                      </div>
                      <div
                        style={{
                          padding: "16px 24px",
                          border: "1px solid #e5e7eb",
                          borderRadius: 12,
                        }}
                      >
                        <div>Total pendientes</div>
                        <strong
                          style={{ fontSize: 28, color: "#10b981" }}
                        >
                          {formatearMoneda(totalPendientesProfesor)}
                        </strong>
                      </div>
                    </div>

                    {["SUPER_ADMIN", "ADMIN"].includes(rolActual) && (
                      <div
                        style={{
                          display: "flex",
                          gap: 10,
                          alignItems: "center",
                          flexWrap: "wrap",
                        }}
                      >
                        <button
                          type="button"
                          style={styles.outlineButton}
                          disabled={eliminandoPruebas || ordenesProfesor.length === 0}
                          onClick={() => {
                            const idsProfesor = ordenesProfesor.map((venta) =>
                              Number(venta.id)
                            );
                            const todasSeleccionadas =
                              idsProfesor.length > 0 &&
                              idsProfesor.every((id) =>
                                ordenesProfesorSeleccionadasBorrar.includes(id)
                              );

                            setOrdenesProfesorSeleccionadasBorrar(
                              todasSeleccionadas ? [] : idsProfesor
                            );
                          }}
                        >
                          {ordenesProfesor.length > 0 &&
                          ordenesProfesor.every((venta) =>
                            ordenesProfesorSeleccionadasBorrar.includes(
                              Number(venta.id)
                            )
                          )
                            ? "Quitar selección"
                            : "Seleccionar todo"}
                        </button>

                        <button
                          type="button"
                          style={{
                            ...styles.deleteIconButton,
                            padding: "8px 10px",
                            minWidth: 48,
                            width: "auto",
                            fontSize: 16,
                            lineHeight: 1,
                            whiteSpace: "nowrap",
                          }}
                          disabled={
                            eliminandoPruebas ||
                            ordenesProfesorSeleccionadasBorrar.length === 0
                          }
                          onClick={eliminarOrdenesProfesorSeleccionadas}
                          title={`Eliminar ${ordenesProfesorSeleccionadasBorrar.length} orden(es) seleccionada(s)`}
                          aria-label={`Eliminar ${ordenesProfesorSeleccionadasBorrar.length} orden(es) seleccionada(s)`}
                        >
                          {eliminandoPruebas
                            ? "…"
                            : `🗑️ ${ordenesProfesorSeleccionadasBorrar.length}`}
                        </button>
                      </div>
                    )}
                  </div>

                  <div style={{ ...styles.tableWrap, marginTop: 24 }}>
                    <table style={styles.table}>
                      <thead>
                        <tr>
                          {["SUPER_ADMIN", "ADMIN"].includes(rolActual) && (
                            <th style={styles.th}>Seleccionar</th>
                          )}
                          <th style={styles.th}>Orden</th>
                          <th style={styles.th}>Nombre</th>
                          <th style={styles.th}>Apellido</th>
                          <th style={styles.th}>Detalles</th>
                          <th style={styles.th}>Fecha</th>
                          <th style={styles.th}>Total</th>
                          <th style={styles.th}>Forma de pago</th>
                          <th style={styles.th}>Estado</th>
                          <th style={styles.th}>Acciones</th>
                        </tr>
                      </thead>
                      <tbody>
                        {ordenesProfesor.length === 0 ? (
                          <tr>
                            <td
                              style={styles.td}
                              colSpan={
                                ["SUPER_ADMIN", "ADMIN"].includes(rolActual)
                                  ? 10
                                  : 9
                              }
                            >
                              No hay datos disponibles
                            </td>
                          </tr>
                        ) : (
                          ordenesProfesor.map((venta) => (
                            <tr key={venta.id}>
                              {["SUPER_ADMIN", "ADMIN"].includes(rolActual) && (
                                <td style={styles.td}>
                                  <input
                                    type="checkbox"
                                    checked={ordenesProfesorSeleccionadasBorrar.includes(
                                      Number(venta.id)
                                    )}
                                    onChange={(e) =>
                                      alternarSeleccionId(
                                        setOrdenesProfesorSeleccionadasBorrar,
                                        venta.id,
                                        e.target.checked
                                      )
                                    }
                                    aria-label={`Seleccionar orden ${venta.id}`}
                                  />
                                </td>
                              )}
                              <td style={styles.td}>#{venta.id}</td>
                              <td style={styles.td}>
                                {profesorDetalle.nombres || "-"}
                              </td>
                              <td style={styles.td}>
                                {profesorDetalle.apellidos || "-"}
                              </td>
                              <td style={styles.td}>
                                {Array.isArray(venta.items) && venta.items.length > 0
                                  ? venta.items
                                      .map((item) => {
                                        const nombre =
                                          item.producto_nombre ||
                                          item.nombre ||
                                          item.descripcion ||
                                          (item.producto_id
                                            ? `Producto #${item.producto_id}`
                                            : "Producto");
                                        const cantidad = Number(item.cantidad || 1);
                                        return `${cantidad} x ${nombre}`;
                                      })
                                      .join(", ")
                                  : "Ver orden"}
                              </td>
                              <td style={styles.td}>
                                {venta.created_at
                                  ? new Date(
                                      venta.created_at
                                    ).toLocaleString()
                                  : "-"}
                              </td>
                              <td style={styles.td}>
                                {formatearMoneda(venta.total || 0)}
                              </td>
                              <td style={styles.td}>
                                {venta.metodo_visual ||
                                  venta.metodo_pago ||
                                  "-"}
                              </td>
                              <td style={styles.td}>
                                {venta.estado || "PAGADA"}
                              </td>
                              <td style={styles.td}>
                                <button
                                  type="button"
                                  style={styles.smallDarkButton}
                                  onClick={() =>
                                    reimprimirVenta(venta)
                                  }
                                >
                                  Reimprimir
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {vistaProfesorDetalle === "historial_anterior" && (
                <div>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 16,
                      flexWrap: "wrap",
                      marginBottom: 20,
                    }}
                  >
                    <div>
                      <h3 style={{ margin: 0 }}>
                        Historial anterior como alumno
                      </h3>
                      <p style={{ margin: "6px 0 0", color: "#64748b" }}>
                        Consulta de solo lectura. Busca ventas antiguas asociadas
                        a un alumno con la misma cédula/código dentro de esta institución.
                      </p>
                    </div>

                    <div
                      style={{
                        display: "flex",
                        gap: 10,
                        flexWrap: "wrap",
                      }}
                    >
                      <button
                        type="button"
                        style={styles.secondaryButton}
                        onClick={() =>
                          cargarHistorialAnteriorProfesor(profesorDetalle)
                        }
                        disabled={cargandoHistorialAnteriorProfesor}
                      >
                        {cargandoHistorialAnteriorProfesor
                          ? "Consultando..."
                          : "Actualizar"}
                      </button>

                      <button
                        type="button"
                        style={styles.secondaryButton}
                        onClick={exportarHistorialAnteriorProfesorExcel}
                        disabled={
                          cargandoHistorialAnteriorProfesor ||
                          historialAnteriorProfesor.length === 0
                        }
                      >
                        Descargar Excel
                      </button>

                      <button
                        type="button"
                        style={styles.outlineButton}
                        onClick={exportarHistorialAnteriorProfesorPdf}
                        disabled={
                          cargandoHistorialAnteriorProfesor ||
                          historialAnteriorProfesor.length === 0
                        }
                      >
                        Descargar PDF
                      </button>
                    </div>
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
                      gap: 14,
                      marginBottom: 20,
                    }}
                  >
                    <div
                      style={{
                        border: "1px solid #e5e7eb",
                        borderRadius: 12,
                        padding: "16px 20px",
                      }}
                    >
                      <div style={{ color: "#64748b", fontSize: 13 }}>
                        Registros anteriores
                      </div>
                      <strong style={{ fontSize: 28 }}>
                        {historialAnteriorProfesor.length}
                      </strong>
                    </div>

                    <div
                      style={{
                        border: "1px solid #e5e7eb",
                        borderRadius: 12,
                        padding: "16px 20px",
                      }}
                    >
                      <div style={{ color: "#64748b", fontSize: 13 }}>
                        Total histórico
                      </div>
                      <strong style={{ fontSize: 28 }}>
                        {formatearMoneda(
                          historialAnteriorProfesor.reduce(
                            (total, venta) => total + Number(venta.total || 0),
                            0
                          )
                        )}
                      </strong>
                    </div>
                  </div>

                  {mensajeHistorialAnteriorProfesor && (
                    <div
                      style={{
                        marginBottom: 18,
                        padding: 14,
                        borderRadius: 10,
                        background: "#f8fafc",
                        color: "#475569",
                        border: "1px solid #e2e8f0",
                      }}
                    >
                      {mensajeHistorialAnteriorProfesor}
                    </div>
                  )}

                  <div style={styles.tableWrap}>
                    <table style={styles.table}>
                      <thead>
                        <tr>
                          <th style={styles.th}>Orden</th>
                          <th style={styles.th}>Fecha</th>
                          <th style={styles.th}>Registrado como</th>
                          <th style={styles.th}>Detalles</th>
                          <th style={styles.th}>Total</th>
                          <th style={styles.th}>Forma de pago</th>
                          <th style={styles.th}>Punto</th>
                        </tr>
                      </thead>
                      <tbody>
                        {cargandoHistorialAnteriorProfesor ? (
                          <tr>
                            <td style={styles.td} colSpan={7}>
                              Consultando historial anterior...
                            </td>
                          </tr>
                        ) : historialAnteriorProfesor.length === 0 ? (
                          <tr>
                            <td style={styles.td} colSpan={7}>
                              No hay consumos anteriores encontrados.
                            </td>
                          </tr>
                        ) : (
                          historialAnteriorProfesor.map((venta) => (
                            <tr key={`hist-alumno-${venta.id}`}>
                              <td style={styles.td}>#{venta.id}</td>
                              <td style={styles.td}>
                                {venta.created_at
                                  ? new Date(venta.created_at).toLocaleString(
                                      "es-EC",
                                      { timeZone: "America/Guayaquil" }
                                    )
                                  : "-"}
                              </td>
                              <td style={styles.td}>
                                {`${venta.alumno_nombres || ""} ${
                                  venta.alumno_apellidos || ""
                                }`.trim() || "Alumno anterior"}
                                {venta.alumno_id
                                  ? ` (ID ${venta.alumno_id})`
                                  : ""}
                              </td>
                              <td style={styles.td}>
                                {Array.isArray(venta.items) &&
                                venta.items.length > 0
                                  ? venta.items
                                      .map((item) => {
                                        const nombre =
                                          item.producto_nombre ||
                                          item.nombre ||
                                          item.descripcion ||
                                          (item.producto_id
                                            ? `Producto #${item.producto_id}`
                                            : "Producto");
                                        const cantidad = Number(
                                          item.cantidad || 1
                                        );
                                        return `${cantidad} x ${nombre}`;
                                      })
                                      .join(", ")
                                  : "Sin detalle"}
                              </td>
                              <td style={styles.td}>
                                {formatearMoneda(venta.total || 0)}
                              </td>
                              <td style={styles.td}>
                                {venta.metodo_pago || "-"}
                              </td>
                              <td style={styles.td}>
                                {venta.ubicacion_visual ||
                                  venta.ubicacion ||
                                  "-"}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {vistaProfesorDetalle === "recargas" && (
                <div>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 16,
                      flexWrap: "wrap",
                      marginBottom: 18,
                    }}
                  >
                    <div>
                      <h3 style={{ margin: 0 }}>Pagos del profesor</h3>
                      <p style={{ margin: "6px 0 0", color: "#64748b" }}>
                        Saldo disponible: {" "}
                        <strong>
                          {formatearMoneda(
                            profesorDetalle.saldo || profesorDetalle.credito || 0
                          )}
                        </strong>
                      </p>
                    </div>

                    <button
                      type="button"
                      style={styles.secondaryButton}
                      onClick={() => cargarCreditosProfesores(profesorDetalle.id)}
                    >
                      Actualizar
                    </button>
                  </div>

                  <form
                    onSubmit={registrarRecargaProfesor}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
                      gap: 12,
                      marginBottom: 22,
                      padding: 16,
                      border: "1px solid #e5e7eb",
                      borderRadius: 12,
                      background: "#f8fafc",
                    }}
                  >
                    <div>
                      <label style={styles.filterLabelTop}>Monto *</label>
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={recargaProfesorForm.monto}
                        onChange={(e) =>
                          setRecargaProfesorForm((prev) => ({
                            ...prev,
                            monto: e.target.value,
                          }))
                        }
                        style={styles.input}
                        placeholder="0.00"
                        required
                      />
                    </div>

                    <div>
                      <label style={styles.filterLabelTop}>Forma de pago</label>
                      <select
                        value={recargaProfesorForm.metodo_pago}
                        onChange={(e) =>
                          setRecargaProfesorForm((prev) => ({
                            ...prev,
                            metodo_pago: e.target.value,
                            numero_comprobante: "",
                            fecha_transferencia: "",
                          }))
                        }
                        style={styles.input}
                      >
                        <option value="EFECTIVO">Efectivo</option>
                        <option value="TRANSFERENCIA">Transferencia</option>
                        {["ADMIN", "SUPER_ADMIN"].includes(rolActual) && (
                          <option value="ROL_DE_PAGOS">Rol de pagos</option>
                        )}
                      </select>
                    </div>

                    {recargaProfesorForm.metodo_pago === "TRANSFERENCIA" && (
                      <>
                        <div>
                          <label style={styles.filterLabelTop}>
                            Fecha de transferencia *
                          </label>
                          <input
                            type="date"
                            value={recargaProfesorForm.fecha_transferencia}
                            onChange={(e) =>
                              setRecargaProfesorForm((prev) => ({
                                ...prev,
                                fecha_transferencia: e.target.value,
                              }))
                            }
                            style={styles.input}
                            required
                          />
                        </div>

                        <div>
                          <label style={styles.filterLabelTop}>No. comprobante *</label>
                          <input
                            type="text"
                            value={recargaProfesorForm.numero_comprobante}
                            onChange={(e) =>
                              setRecargaProfesorForm((prev) => ({
                                ...prev,
                                numero_comprobante: e.target.value,
                              }))
                            }
                            style={styles.input}
                            placeholder="Número de comprobante"
                            maxLength={100}
                            required
                          />
                        </div>
                      </>
                    )}

                    <div>
                      <label style={styles.filterLabelTop}>Observación</label>
                      <input
                        type="text"
                        value={recargaProfesorForm.observacion}
                        onChange={(e) =>
                          setRecargaProfesorForm((prev) => ({
                            ...prev,
                            observacion: e.target.value,
                          }))
                        }
                        style={styles.input}
                        placeholder="Opcional"
                        maxLength={500}
                      />
                    </div>

                    <div style={{ display: "flex", alignItems: "end" }}>
                      <button
                        type="submit"
                        style={styles.button}
                        disabled={guardandoRecargaProfesor}
                      >
                        {guardandoRecargaProfesor
                          ? "Registrando..."
                          : recargaProfesorForm.metodo_pago === "EFECTIVO"
                          ? "Recargar / pagar en efectivo"
                          : recargaProfesorForm.metodo_pago === "TRANSFERENCIA"
                          ? "Recargar / pagar por transferencia"
                          : "Cruzar por rol de pagos"}
                      </button>
                    </div>
                  </form>

                  <div style={styles.tableWrap}>
                    <table style={styles.table}>
                      <thead>
                        <tr>
                          <th style={styles.th}>Fecha</th>
                          <th style={styles.th}>Monto</th>
                          <th style={styles.th}>Forma</th>
                          <th style={styles.th}>Banco</th>
                          <th style={styles.th}>Comprobante</th>
                          <th style={styles.th}>Usuario</th>
                          <th style={styles.th}>Cuenta pendiente</th>
                          <th style={styles.th}>Estado</th>
                        </tr>
                      </thead>
                      <tbody>
                        {creditosProfesoresFiltrados.filter(
                          (movimiento) =>
                            Number(movimiento.profesor_id) ===
                              Number(profesorDetalle.id) &&
                            movimiento.tipo === "RECARGA"
                        ).length === 0 ? (
                          <tr>
                            <td style={styles.td} colSpan={8}>
                              No hay pagos registrados.
                            </td>
                          </tr>
                        ) : (
                          creditosProfesoresFiltrados
                            .filter(
                              (movimiento) =>
                                Number(movimiento.profesor_id) ===
                                  Number(profesorDetalle.id) &&
                                movimiento.tipo === "RECARGA"
                            )
                            .map((movimiento) => (
                              <tr key={movimiento.id}>
                                <td style={styles.td}>
                                  {movimiento.created_at
                                    ? new Date(movimiento.created_at).toLocaleString(
                                        "es-EC",
                                        { timeZone: "America/Guayaquil" }
                                      )
                                    : "-"}
                                </td>
                                <td style={styles.td}>
                                  {formatearMoneda(movimiento.monto || 0)}
                                </td>
                                <td style={styles.td}>
                                  {movimiento.metodo_pago || "EFECTIVO"}
                                </td>
                                <td style={styles.td}>{movimiento.banco || "-"}</td>
                                <td style={styles.td}>
                                  {movimiento.numero_comprobante || "-"}
                                </td>
                                <td style={styles.td}>
                                  {movimiento.usuario_nombre ||
                                    movimiento.usuario_correo ||
                                    "Sistema"}
                                </td>
                                <td style={styles.td}>
                                  {formatearMoneda(movimiento.saldo_nuevo || 0)}
                                </td>
                                <td style={styles.td}>
                                  {movimiento.estado || "ACTIVO"}
                                </td>
                              </tr>
                            ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {vistaProfesorDetalle === "dispositivos" && (
                <div style={{ textAlign: "center", color: "#64748b", padding: 40 }}>
                  No hay dispositivos registrados para este profesor.
                </div>
              )}

              {puedeConsultarCuentasProfesores && vistaProfesorDetalle === "creditos" && (
                <div>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 16,
                      flexWrap: "wrap",
                      marginBottom: 20,
                    }}
                  >
                    <div>
                      <h3 style={{ margin: 0 }}>
                        Historial cuentas por pagar,{" "}
                        {`${profesorDetalle.nombres || ""} ${
                          profesorDetalle.apellidos || ""
                        }`.trim()}
                      </h3>

                      <p style={{ margin: "6px 0 0", color: "#64748b" }}>
                        Saldo a favor:{" "}
                        <strong>
                          {formatearMoneda(
                            profesorDetalle.saldo ??
                              profesorDetalle.credito ??
                              0
                          )}
                        </strong>
                      </p>
                    </div>

                    <button
                      type="button"
                      style={styles.secondaryButton}
                      onClick={() =>
                        cargarCreditosProfesores(profesorDetalle.id)
                      }
                    >
                      Actualizar
                    </button>
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns:
                        "repeat(auto-fit, minmax(210px, 1fr))",
                      gap: 14,
                      marginBottom: 20,
                    }}
                  >
                    <div
                      style={{
                        background: "#ffffff",
                        border: "1px solid #e5e7eb",
                        borderRadius: 14,
                        minHeight: 130,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        boxShadow: "0 8px 24px rgba(15,23,42,.06)",
                      }}
                    >
                      <div style={{ textAlign: "center" }}>
                        <div
                          style={{
                            fontSize: 16,
                            color: "#0f172a",
                            marginBottom: 10,
                          }}
                        >
                          Saldo a favor
                        </div>
                        <strong
                          style={{
                            fontSize: 38,
                            lineHeight: 1,
                            color: "#0f766e",
                          }}
                        >
                          {formatearMoneda(
                            profesorDetalle.saldo ??
                              profesorDetalle.credito ??
                              0
                          )}
                        </strong>
                      </div>
                    </div>

                    <div
                      style={{
                        background: "#ffffff",
                        border: "1px solid #e5e7eb",
                        borderRadius: 14,
                        minHeight: 130,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        boxShadow: "0 8px 24px rgba(15,23,42,.06)",
                      }}
                    >
                      <div style={{ textAlign: "center" }}>
                        <div
                          style={{
                            fontSize: 16,
                            color: "#0f172a",
                            marginBottom: 10,
                          }}
                        >
                          Cuenta por pagar
                        </div>
                        <strong
                          style={{
                            fontSize: 38,
                            lineHeight: 1,
                            color: "#003b66",
                          }}
                        >
                          {formatearMoneda(profesorDetalle.cuentas_por_pagar ?? profesorDetalle.credito_utilizado ?? 0)}
                        </strong>
                      </div>
                    </div>

                    <div
                      style={{
                        background: "#ffffff",
                        border: "1px solid #e5e7eb",
                        borderRadius: 14,
                        minHeight: 130,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        boxShadow: "0 8px 24px rgba(15,23,42,.06)",
                      }}
                    >
                      <div style={{ textAlign: "center" }}>
                        <div
                          style={{
                            fontSize: 16,
                            color: "#0f172a",
                            marginBottom: 10,
                          }}
                        >
                          Pendiente por pagar
                        </div>
                        <strong
                          style={{
                            fontSize: 38,
                            lineHeight: 1,
                            color: "#28c58b",
                          }}
                        >
                          {formatearMoneda(profesorDetalle.cuentas_por_pagar ?? profesorDetalle.credito_utilizado ?? 0)}
                        </strong>
                      </div>
                    </div>

                    <div
                      style={{
                        background: "#ffffff",
                        border: "1px solid #e5e7eb",
                        borderRadius: 14,
                        minHeight: 130,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        boxShadow: "0 8px 24px rgba(15,23,42,.06)",
                      }}
                    >
                      <div style={{ textAlign: "center" }}>
                        <div
                          style={{
                            fontSize: 16,
                            color: "#0f172a",
                            marginBottom: 10,
                          }}
                        >
                          Compras por pagar
                        </div>
                        <strong
                          style={{
                            fontSize: 38,
                            lineHeight: 1,
                            color: "#003b66",
                          }}
                        >
                          {formatearMoneda(profesorDetalle.cuentas_por_pagar ?? profesorDetalle.credito_utilizado ?? 0)}
                        </strong>
                      </div>
                    </div>
                  </div>

                  <div
                    style={{
                      padding: 16,
                      marginBottom: 18,
                      border: "1px solid #e5e7eb",
                      borderRadius: 12,
                      background: "#f8fafc",
                    }}
                  >
                    <strong>Cuentas por pagar</strong>
                    <div style={{ marginTop: 6, color: "#64748b" }}>
                      Las compras se acumulan automáticamente y los pagos se descuentan de los consumos pendientes más antiguos.
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 16 }}>
                    <button
                      type="button"
                      style={modoCuentasProfesor === "pendientes" ? styles.secondaryButton : styles.outlineButton}
                      onClick={() => setModoCuentasProfesor("pendientes")}
                    >
                      Solo pendientes de cobro
                    </button>
                    <button
                      type="button"
                      style={modoCuentasProfesor === "ordenes_pagadas" ? styles.secondaryButton : styles.outlineButton}
                      onClick={() => setModoCuentasProfesor("ordenes_pagadas")}
                    >
                      Órdenes pagadas
                    </button>
                    <button
                      type="button"
                      style={modoCuentasProfesor === "historial" ? styles.secondaryButton : styles.outlineButton}
                      onClick={() => setModoCuentasProfesor("historial")}
                    >
                      Historial completo
                    </button>
                    <button
                      type="button"
                      style={styles.outlineButton}
                      onClick={() => exportarVistaCuentasProfesor("excel", ordenesProfesor)}
                      disabled={cargandoCreditosProfesores && modoCuentasProfesor !== "ordenes_pagadas"}
                      title="Exportar solo la vista seleccionada a Excel"
                    >
                      Exportar Excel
                    </button>
                    <button
                      type="button"
                      style={styles.outlineButton}
                      onClick={() => exportarVistaCuentasProfesor("pdf", ordenesProfesor)}
                      disabled={cargandoCreditosProfesores && modoCuentasProfesor !== "ordenes_pagadas"}
                      title="Exportar solo la vista seleccionada a PDF"
                    >
                      Exportar PDF
                    </button>
                  </div>

                  {modoCuentasProfesor === "pendientes" && (
                    <div>
                      <div style={{ ...styles.box, marginBottom: 14, padding: 14 }}>
                        <strong>Seguimiento de cobro</strong>
                        <p style={{ margin: "6px 0" }}>
                          Consumos pendientes: <strong>{consumosProfesorPendientes.length}</strong>
                          {" · "}Total identificado: <strong>{formatearMoneda(totalConsumosProfesorPendientes)}</strong>
                          {" · "}Deuda registrada: <strong>{formatearMoneda(profesorDetalle.cuentas_por_pagar ?? profesorDetalle.credito_utilizado ?? 0)}</strong>
                        </p>
                        {Math.abs(totalConsumosProfesorPendientes - Number(profesorDetalle.cuentas_por_pagar ?? profesorDetalle.credito_utilizado ?? 0)) > 0.009 && !cargandoCreditosProfesores && (
                          <p style={{ color: "#b45309", fontWeight: 700, margin: "8px 0 0" }}>
                            Atención: el detalle pendiente no coincide con la deuda del resumen.
                            No se modificaron registros ni saldos. Revisar conciliación antes de cobrar por concepto.
                          </p>
                        )}
                        <p style={{ color: "#64748b", margin: "6px 0 0", fontSize: 13 }}>
                          Se muestran únicamente consumos activos con saldo pendiente mayor a cero, por ID único,
                          ordenados del más antiguo al más reciente. Los abonos se aplican por el flujo existente.
                        </p>
                      </div>
                      <div style={styles.tableWrap}>
                        <table style={styles.table}>
                          <thead>
                            <tr>
                              <th style={styles.th}>Fecha</th>
                              <th style={styles.th}>Orden ID</th>
                              <th style={styles.th}>Productos vendidos</th>
                              <th style={styles.th}>Comercio</th>
                              <th style={styles.th}>Operador</th>
                              <th style={styles.th}>Consumo</th>
                              <th style={styles.th}>Abonado</th>
                              <th style={styles.th}>Pendiente</th>
                            </tr>
                          </thead>
                          <tbody>
                            {cargandoCreditosProfesores ? (
                              <tr><td style={styles.td} colSpan={8}>Cargando pendientes...</td></tr>
                            ) : consumosProfesorPendientes.length === 0 ? (
                              <tr><td style={styles.td} colSpan={8}>No hay consumos individuales pendientes identificados.</td></tr>
                            ) : consumosProfesorPendientes.map((movimiento) => {
                              const monto = Number(movimiento.monto || 0);
                              const pendiente = Number(movimiento.saldo_pendiente || 0);
                              const abonado = Math.max(0, monto - pendiente);
                              return (
                                <tr key={`pendiente-profesor-${movimiento.id}`}>
                                  <td style={styles.td}>{formatearFechaHora(movimiento.created_at)}</td>
                                  <td style={styles.td}>{movimiento.venta_id || "Sin orden asociada"}</td>
                                  <td style={{ ...styles.td, minWidth: 180 }}>{describirProductosConsumoProfesor(movimiento, ordenesProfesor)}</td>
                                  <td style={styles.td}>{movimiento.comercio || "POS NUBE"}</td>
                                  <td style={styles.td}>{movimiento.usuario_nombre || movimiento.usuario_correo || "Sistema"}</td>
                                  <td style={styles.td}>{formatearMoneda(monto)}</td>
                                  <td style={styles.td}>{formatearMoneda(abonado)}</td>
                                  <td style={{ ...styles.td, fontWeight: 700, color: "#b45309" }}>{formatearMoneda(pendiente)}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {modoCuentasProfesor === "ordenes_pagadas" && (
                    <div>
                      <div style={{ ...styles.box, marginBottom: 14, padding: 14 }}>
                        <strong>Detalle de órdenes contabilizadas como pagadas</strong>
                        <p style={{ margin: "6px 0" }}>
                          Órdenes: <strong>{ordenesProfesor.filter((venta) => String(venta.estado || "PAGADA").toUpperCase() !== "PENDIENTE").length}</strong>
                          {" · "}Total mostrado en Órdenes: <strong>{formatearMoneda(totalPagadasProfesor)}</strong>
                        </p>
                        <p style={{ color: "#64748b", margin: "6px 0 0", fontSize: 13 }}>
                          Esta vista reproduce exactamente el criterio de “Total pagadas” de la pestaña Órdenes.
                          Una orden no marcada como PENDIENTE no demuestra por sí sola que se haya cobrado
                          una deuda de crédito. Para verificar abonos, conserva el Historial completo de cuentas por pagar.
                        </p>
                      </div>
                      <div style={styles.tableWrap}>
                        <table style={styles.table}>
                          <thead>
                            <tr>
                              <th style={styles.th}>Orden ID</th>
                              <th style={styles.th}>Fecha</th>
                              <th style={styles.th}>Productos</th>
                              <th style={styles.th}>Forma de pago</th>
                              <th style={styles.th}>Estado de orden</th>
                              <th style={styles.th}>Total</th>
                            </tr>
                          </thead>
                          <tbody>
                            {ordenesProfesor.filter((venta) => String(venta.estado || "PAGADA").toUpperCase() !== "PENDIENTE").length === 0 ? (
                              <tr><td style={styles.td} colSpan={6}>No hay órdenes contabilizadas como pagadas.</td></tr>
                            ) : (
                              ordenesProfesor
                                .filter((venta) => String(venta.estado || "PAGADA").toUpperCase() !== "PENDIENTE")
                                .map((venta) => (
                                  <tr key={`pagada-profesor-${venta.id}`}>
                                    <td style={styles.td}>#{venta.id}</td>
                                    <td style={styles.td}>{formatearFechaHora(venta.created_at)}</td>
                                    <td style={styles.td}>
                                      {Array.isArray(venta.items) && venta.items.length > 0
                                        ? venta.items.map((item) => {
                                            const nombre = item.producto_nombre || item.nombre || item.descripcion ||
                                              (item.producto_id ? `Producto #${item.producto_id}` : "Producto");
                                            return `${Number(item.cantidad || 1)} x ${nombre}`;
                                          }).join(", ")
                                        : "Ver orden en la pestaña Órdenes"}
                                    </td>
                                    <td style={styles.td}>{venta.metodo_visual || venta.metodo_pago || "-"}</td>
                                    <td style={styles.td}>{venta.estado || "PAGADA"}</td>
                                    <td style={styles.td}>{formatearMoneda(venta.total || 0)}</td>
                                  </tr>
                                ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {modoCuentasProfesor === "historial" && (
                  <div style={styles.tableWrap}>
                    <table style={styles.table}>
                      <thead>
                        <tr>
                          <th style={styles.th}>Comercio</th>
                          <th style={styles.th}>
                            Usuario que hizo el pago
                          </th>
                          <th style={styles.th}>Tipo</th>
                          <th style={styles.th}>Monto</th>
                          <th style={styles.th}>Saldo del movimiento (histórico)</th>
                          <th style={styles.th}>Fecha</th>
                          <th style={styles.th}>Estado</th>
                          <th style={styles.th}>Acciones</th>
                        </tr>
                      </thead>

                      <tbody>
                        {cargandoCreditosProfesores ? (
                          <tr>
                            <td style={styles.td} colSpan={8}>
                              Cargando historial...
                            </td>
                          </tr>
                        ) : creditosProfesoresFiltrados.filter(
                            (movimiento) =>
                              Number(movimiento.profesor_id) ===
                              Number(profesorDetalle.id)
                          ).length === 0 ? (
                          <tr>
                            <td style={styles.td} colSpan={8}>
                              No hay datos disponibles
                            </td>
                          </tr>
                        ) : (
                          creditosProfesoresFiltrados
                            .filter(
                              (movimiento) =>
                                Number(movimiento.profesor_id) ===
                                Number(profesorDetalle.id)
                            )
                            .map((movimiento) => (
                              <tr key={movimiento.id}>
                                <td style={styles.td}>
                                  {movimiento.comercio || "POS NUBE"}
                                </td>
                                <td style={styles.td}>
                                  {movimiento.usuario_nombre ||
                                    movimiento.usuario_correo ||
                                    "Sistema"}
                                </td>
                                <td style={styles.td}>
                                  {movimiento.tipo || "-"}
                                </td>
                                <td style={styles.td}>
                                  {formatearMoneda(
                                    movimiento.monto || 0
                                  )}
                                </td>
                                <td style={styles.td}>
                                  {formatearMoneda(
                                    movimiento.saldo_nuevo || 0
                                  )}
                                </td>
                                <td style={styles.td}>
                                  {formatearFechaHora(
                                    movimiento.created_at
                                  )}
                                </td>
                                <td style={styles.td}>
                                  {movimiento.estado || "ACTIVO"}
                                </td>
                                <td style={styles.td}>
                                  {esAdminCuentasProfesores && movimiento.estado !== "ANULADO" &&
                                  String(movimiento.tipo || "").trim().toUpperCase() === "CONSUMO" &&
                                  Number(movimiento.venta_id || 0) > 0 ? (
                                    <button
                                      type="button"
                                      style={styles.smallDangerButton}
                                      onClick={() =>
                                        anularCreditoProfesor(
                                          movimiento
                                        )
                                      }
                                    >
                                      Anular
                                    </button>
                                  ) : (
                                    "-"
                                  )}
                                </td>
                              </tr>
                            ))
                        )}
                      </tbody>
                    </table>
                  </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      );
    })()}

    {puedeConsultarCuentasProfesores && vistaProfesoresInterna === "creditos" && (
      <div style={styles.box}>
        <div style={styles.pageHeaderSmall}>
          <h3 style={{ margin: 0 }}>
            Historial cuentas por pagar de profesores
          </h3>

          <div style={styles.headerActions}>
            <button
              type="button"
              style={styles.outlineButton}
              onClick={() =>
                setVistaProfesoresInterna("profesores")
              }
            >
              Volver a Profesores
            </button>

            <button
              type="button"
              style={styles.secondaryButton}
              onClick={exportarCreditosProfesores}
            >
              Exportar
            </button>
          </div>
        </div>

        <div style={styles.filtersGrid}>
          <div style={styles.filterField}>
            <label style={styles.label}>Fecha inicial</label>
            <input
              type="date"
              value={creditosProfesoresFiltros.fecha_inicio}
              onChange={(e) =>
                setCreditosProfesoresFiltros({
                  ...creditosProfesoresFiltros,
                  fecha_inicio: e.target.value,
                })
              }
              style={styles.input}
            />
          </div>

          <div style={styles.filterField}>
            <label style={styles.label}>Fecha final</label>
            <input
              type="date"
              value={creditosProfesoresFiltros.fecha_fin}
              onChange={(e) =>
                setCreditosProfesoresFiltros({
                  ...creditosProfesoresFiltros,
                  fecha_fin: e.target.value,
                })
              }
              style={styles.input}
            />
          </div>

          <div style={styles.filterFieldWide}>
            <label style={styles.label}>Buscar</label>
            <input
              type="text"
              placeholder="Profesor, comercio, usuario o tipo"
              value={creditosProfesoresFiltros.texto}
              onChange={(e) =>
                setCreditosProfesoresFiltros({
                  ...creditosProfesoresFiltros,
                  texto: e.target.value,
                })
              }
              style={styles.input}
            />
          </div>
        </div>

        <div style={styles.filterButtons}>
          <button
            type="button"
            style={styles.button}
            onClick={() => cargarCreditosProfesores()}
          >
            Filtrar
          </button>

          <button
            type="button"
            style={styles.outlineButton}
            onClick={() => {
              setCreditosProfesoresFiltros({
                fecha_inicio: "",
                fecha_fin: "",
                texto: "",
              });
              window.setTimeout(
                () => cargarCreditosProfesores(),
                0
              );
            }}
          >
            Borrar filtros
          </button>
        </div>

        <div style={{ marginTop: 20 }}>
          <div style={styles.tableWrap}>
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>Profesor</th>
                  <th style={styles.th}>Comercio</th>
                  <th style={styles.th}>
                    Usuario que hizo el pago
                  </th>
                  <th style={styles.th}>Tipo</th>
                  <th style={styles.th}>Monto</th>
                  <th style={styles.th}>Cuenta pendiente</th>
                  <th style={styles.th}>Fecha</th>
                  <th style={styles.th}>Estado</th>
                  <th style={styles.th}>Acciones</th>
                </tr>
              </thead>

              <tbody>
                {cargandoCreditosProfesores ? (
                  <tr>
                    <td style={styles.td} colSpan={9}>
                      Cargando historial...
                    </td>
                  </tr>
                ) : creditosProfesoresFiltrados.length === 0 ? (
                  <tr>
                    <td style={styles.td} colSpan={9}>
                      No hay datos disponibles
                    </td>
                  </tr>
                ) : (
                  creditosProfesoresFiltrados.map(
                    (movimiento) => (
                      <tr key={movimiento.id}>
                        <td style={styles.td}>
                          {`${movimiento.nombres || ""} ${
                            movimiento.apellidos || ""
                          }`.trim()}
                        </td>
                        <td style={styles.td}>
                          {movimiento.comercio || "POS NUBE"}
                        </td>
                        <td style={styles.td}>
                          {movimiento.usuario_nombre ||
                            movimiento.usuario_correo ||
                            "Sistema"}
                        </td>
                        <td style={styles.td}>
                          {movimiento.tipo || "-"}
                        </td>
                        <td style={styles.td}>
                          {formatearMoneda(
                            movimiento.monto || 0
                          )}
                        </td>
                        <td style={styles.td}>
                          {formatearMoneda(
                            movimiento.saldo_nuevo || 0
                          )}
                        </td>
                        <td style={styles.td}>
                          {formatearFechaHora(
                            movimiento.created_at
                          )}
                        </td>
                        <td style={styles.td}>
                          {movimiento.estado || "ACTIVO"}
                        </td>
                        <td style={styles.td}>
                          {esAdminCuentasProfesores && movimiento.estado !== "ANULADO" && String(movimiento.tipo || "").toUpperCase() !== "CRUCE_ROL" ? (
                            <button
                              type="button"
                              style={styles.smallDangerButton}
                              onClick={() =>
                                anularCreditoProfesor(movimiento)
                              }
                            >
                              Anular
                            </button>
                          ) : (
                            "-"
                          )}
                        </td>
                      </tr>
                    )
                  )
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    )}
  </>
)}
      {vista === "inventario" && (
  <>
    <div style={styles.pageHeader}>
      <div>
        <h1 style={styles.dashboardTitle}>Stock</h1>
        <p style={{margin:"6px 0 0",color:"#64748b"}}>
          Control de ingresos y egresos de inventario por ubicación.
        </p>
      </div>

      <div style={styles.headerActions}>
        <button
          type="button"
          style={styles.refreshButton}
          onClick={() => cargarExistenciasInventario()}
        >
          Refrescar stock
        </button>

        {puede("inventario.gestionar")&&(
          <button
            type="button"
            style={styles.button}
            onClick={()=>{
              setNuevoProductoStockForm((p)=>({
                ...p,
                ubicacion_inicial:
                  p.ubicacion_inicial ||
                  jornadaActiva?.punto_nombre ||
                  puntosOperacion[0]?.nombre ||
                  "PRINCIPAL",
              }));
              setMostrarNuevoProductoStock(true);
            }}
          >
            + Nuevo producto
          </button>
        )}

        {["SUPER_ADMIN","ADMIN"].includes(rolActual)&&(
          <button
            type="button"
            style={styles.outlineButton}
            onClick={()=>setMostrarPuntosStock((v)=>!v)}
          >
            Puntos / ubicaciones
          </button>
        )}

        <button
          type="button"
          style={styles.outlineButton}
          onClick={exportarStockExcel}
        >
          Exportar existencias
        </button>

        <button
          type="button"
          style={styles.outlineButton}
          onClick={abrirReporteStock}
        >
          Reporte movimientos
        </button>

        {puede("inventario.gestionar")&&(
          <button
            type="button"
            style={styles.button}
            onClick={()=>inputImportarStockRef.current?.click()}
          >
            Importar productos
          </button>
        )}

        <input
          ref={inputImportarStockRef}
          type="file"
          accept=".csv,.txt,.xlsx,.xls"
          onChange={importarStockArchivo}
          style={{display:"none"}}
        />
      </div>
    </div>

    {mostrarReporteStock&&(
      <div style={{...styles.box,marginBottom:20,border:"1px solid #cbd5e1"}}>
        <div style={styles.pageHeaderSmall}>
          <div>
            <h2 style={{margin:0}}>Reporte de movimientos de stock</h2>
            <p style={{color:"#64748b",margin:"6px 0 0"}}>
              Consulta cuándo se cargó o movió inventario, por fecha, producto, familia y ubicación.
            </p>
          </div>

          <button
            type="button"
            style={styles.outlineButton}
            onClick={()=>setMostrarReporteStock(false)}
          >
            Cerrar reporte
          </button>
        </div>

        <div style={{...styles.filtersGrid,marginTop:18}}>
          <div style={styles.filterField}>
            <label style={styles.filterLabelTop}>Fecha inicial</label>
            <input
              type="date"
              style={styles.input}
              value={reporteStockFiltros.fecha_inicio}
              onChange={(e)=>setReporteStockFiltros((p)=>({
                ...p,
                fecha_inicio:e.target.value,
              }))}
            />
          </div>

          <div style={styles.filterField}>
            <label style={styles.filterLabelTop}>Fecha final</label>
            <input
              type="date"
              style={styles.input}
              value={reporteStockFiltros.fecha_fin}
              onChange={(e)=>setReporteStockFiltros((p)=>({
                ...p,
                fecha_fin:e.target.value,
              }))}
            />
          </div>

          <div style={styles.filterField}>
            <label style={styles.filterLabelTop}>Producto</label>
            <select
              style={styles.input}
              value={reporteStockFiltros.producto_id}
              onChange={(e)=>setReporteStockFiltros((p)=>({
                ...p,
                producto_id:e.target.value,
              }))}
            >
              <option value="">Todos los productos</option>

              {productos
                .filter((p)=>p?.activo!==false)
                .slice()
                .sort((a,b)=>
                  String(a.nombre||"").localeCompare(String(b.nombre||""))
                )
                .map((p)=>(
                  <option key={p.id} value={p.id}>
                    {p.nombre}{p.codigo?` · ${p.codigo}`:""}
                  </option>
                ))}
            </select>
          </div>

          <div style={styles.filterField}>
            <label style={styles.filterLabelTop}>Familia</label>
            <select
              style={styles.input}
              value={reporteStockFiltros.familia}
              onChange={(e)=>setReporteStockFiltros((p)=>({
                ...p,
                familia:e.target.value,
              }))}
            >
              <option value="">Todas las familias</option>

              {familiasOperacionStock.map((familia)=>(
                <option key={familia} value={familia}>
                  {familia}
                </option>
              ))}
            </select>
          </div>

          <div style={styles.filterField}>
            <label style={styles.filterLabelTop}>Tipo de movimiento</label>
            <select
              style={styles.input}
              value={reporteStockFiltros.tipo}
              onChange={(e)=>setReporteStockFiltros((p)=>({
                ...p,
                tipo:e.target.value,
              }))}
            >
              <option value="TODOS">Todos</option>
              <option value="CARGA">Ingreso</option>
              <option value="VENTA">Venta</option>
              <option value="TRANSFERENCIA_ENTRADA">Transferencia entrada</option>
              <option value="TRANSFERENCIA_SALIDA">Transferencia salida</option>
              <option value="BAJA">Baja</option>
              <option value="CORTESIA">Cortesía</option>
              <option value="AJUSTE">Ajuste</option>
            </select>
          </div>

          <div style={styles.filterField}>
            <label style={styles.filterLabelTop}>Ubicación</label>
            <select
              style={styles.input}
              value={reporteStockFiltros.ubicacion}
              onChange={(e)=>setReporteStockFiltros((p)=>({
                ...p,
                ubicacion:e.target.value,
              }))}
            >
              <option value="">Todas las ubicaciones</option>

              {[...new Set([
                ...(puntosOperacion||[]).map((p)=>p?.nombre),
                ...(puntosInventario||[]),
              ].filter(Boolean))].map((ubicacion)=>(
                <option key={ubicacion} value={ubicacion}>
                  {ubicacion}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div style={{...styles.filterButtons,marginTop:16}}>
          <button
            type="button"
            style={styles.button}
            onClick={()=>cargarReporteStock()}
            disabled={cargandoReporteStock}
          >
            {cargandoReporteStock?"Consultando...":"Consultar"}
          </button>

          <button
            type="button"
            style={styles.outlineButton}
            onClick={limpiarReporteStock}
            disabled={cargandoReporteStock}
          >
            Borrar filtros
          </button>

          <button
            type="button"
            style={styles.exportButton}
            onClick={exportarReporteStockExcel}
            disabled={!reporteStock.length}
          >
            Exportar Excel
          </button>

          <button
            type="button"
            style={styles.exportButton}
            onClick={exportarReporteStockPdf}
            disabled={!reporteStock.length}
          >
            Exportar PDF
          </button>

          <span style={{
            alignSelf:"center",
            fontWeight:700,
            color:"#475569",
          }}>
            {reporteStock.length} movimientos
          </span>
        </div>

        {cargandoReporteStock?(
          <p style={{marginTop:18}}>
            Cargando movimientos...
          </p>
        ):reporteStock.length===0?(
          <p style={{marginTop:18}}>
            No hay movimientos para los filtros seleccionados.
          </p>
        ):(
          <div style={{...styles.tableWrap,marginTop:18}}>
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>Fecha</th>
                  <th style={styles.th}>Hora</th>
                  <th style={styles.th}>Usuario</th>
                  <th style={styles.th}>Producto</th>
                  <th style={styles.th}>Saldo de inicio</th>
                  <th style={styles.th}>Movimiento</th>
                  <th style={styles.th}>Cantidad</th>
                  <th style={styles.th}>Saldo final</th>
                </tr>
              </thead>

              <tbody>
                {reporteStock.map((mov)=>(
                  <tr key={mov.id}>
                    <td style={styles.td}>
                      {formatearFechaReporteStock(mov.fecha)}
                    </td>

                    <td style={styles.td}>
                      {formatearHoraReporteStock(mov.fecha)}
                    </td>

                    <td style={styles.td}>
                      {mov.usuario_nombre||"Sistema"}
                    </td>

                    <td style={styles.td}>
                      <strong>{mov.producto_nombre||"Producto"}</strong>
                    </td>

                    <td style={styles.td}>
                      {mov.stock_anterior==null
                        ? "-"
                        : Number(mov.stock_anterior)}
                    </td>

                    <td style={styles.td}>
                      {obtenerMovimientoReporteStock(mov)}
                    </td>

                    <td style={styles.td}>
                      {Number(mov.cantidad||0)}
                    </td>

                    <td style={styles.td}>
                      {mov.stock_nuevo==null
                        ? "-"
                        : Number(mov.stock_nuevo)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    )}

    <div style={{
      ...styles.box,
      marginBottom:20,
      border:"1px solid #bfdbfe",
      background:"#eff6ff"
    }}>
      <div style={{
        display:"flex",
        justifyContent:"space-between",
        gap:16,
        flexWrap:"wrap",
        alignItems:"center"
      }}>
        <div>
          <strong style={{fontSize:18}}>
            {["ADMIN","SUPER_ADMIN"].includes(rolActual)
              ? "Administración"
              : `Punto de trabajo: ${localNuevaOrden||"PUNTO"}`}
          </strong>
          <div style={{color:"#64748b",marginTop:6}}>
            Operador:{" "}
            {usuario?.nombre||
              usuario?.correo||
              "-"}
          </div>
        </div>

        {!["ADMIN","SUPER_ADMIN"].includes(rolActual)&&(
          <div style={{color:"#64748b",fontSize:13,fontWeight:600}}>
            El cierre se calcula por los movimientos reales de este operador y punto.
          </div>
        )}
      </div>
    </div>

    {mostrarPuntosStock&&(
      <div style={{...styles.box,marginBottom:20}}>
        <div style={styles.pageHeaderSmall}>
          <div>
            <h2 style={{margin:0}}>Puntos / ubicaciones</h2>
            <p style={{color:"#64748b",margin:"6px 0 0"}}>
              Crea o edita BAR PRINCIPAL, KIOSKO y demás ubicaciones.
            </p>
          </div>
          <button
            type="button"
            style={styles.outlineButton}
            onClick={()=>setMostrarPuntosStock(false)}
          >
            Cerrar
          </button>
        </div>

        <form
          onSubmit={crearPuntoOperacion}
          style={{...styles.filtersGrid,marginTop:18}}
        >
          <div style={styles.filterField}>
            <label style={styles.label}>Nombre *</label>
            <input
              style={styles.input}
              value={nuevoPuntoForm.nombre}
              onChange={(e)=>setNuevoPuntoForm((p)=>({...p,nombre:e.target.value}))}
              placeholder="Ej. KIOSKO"
            />
          </div>
          <div style={styles.filterField}>
            <label style={styles.label}>Código</label>
            <input
              style={styles.input}
              value={nuevoPuntoForm.codigo}
              onChange={(e)=>setNuevoPuntoForm((p)=>({...p,codigo:e.target.value}))}
            />
          </div>
          <div style={styles.filterField}>
            <label style={styles.label}>Descripción</label>
            <input
              style={styles.input}
              value={nuevoPuntoForm.descripcion}
              onChange={(e)=>setNuevoPuntoForm((p)=>({...p,descripcion:e.target.value}))}
            />
          </div>
          <div style={{display:"flex",alignItems:"end"}}>
            <button type="submit" style={styles.button}>Crear ubicación</button>
          </div>
        </form>

        <div style={{display:"grid",gap:10,marginTop:18}}>
          {puntosOperacion
            .filter((punto)=>Number(obtenerInstitucionActivaId())!==2 ||
              normalizarUbicacionFrontend(punto.nombre,2)!=="BAR PRINCIPAL" ||
              String(punto.nombre||"").trim().toUpperCase()!=="PRINCIPAL")
            .map((punto)=>(
            <div
              key={punto.id}
              style={{
                display:"flex",
                justifyContent:"space-between",
                gap:12,
                alignItems:"center",
                padding:12,
                border:"1px solid #e2e8f0",
                borderRadius:10
              }}
            >
              <div>
                <strong>{punto.nombre}</strong>
                <div style={{color:"#64748b",fontSize:14}}>
                  {punto.codigo||"-"} · {punto.descripcion||"Sin descripción"}
                </div>
              </div>
              <button
                type="button"
                style={styles.outlineButton}
                onClick={()=>comenzarEdicionPunto(punto)}
              >
                Editar
              </button>
            </div>
          ))}
        </div>

        {editarPuntoStock&&(
          <form
            onSubmit={guardarEdicionPunto}
            style={{
              ...styles.filtersGrid,
              marginTop:20,
              paddingTop:18,
              borderTop:"1px solid #e2e8f0"
            }}
          >
            <div style={styles.filterField}>
              <label style={styles.label}>Nombre *</label>
              <input
                style={styles.input}
                value={editarPuntoStock.nombre}
                onChange={(e)=>setEditarPuntoStock((p)=>({...p,nombre:e.target.value}))}
              />
            </div>
            <div style={styles.filterField}>
              <label style={styles.label}>Código</label>
              <input
                style={styles.input}
                value={editarPuntoStock.codigo}
                onChange={(e)=>setEditarPuntoStock((p)=>({...p,codigo:e.target.value}))}
              />
            </div>
            <div style={styles.filterField}>
              <label style={styles.label}>Descripción</label>
              <input
                style={styles.input}
                value={editarPuntoStock.descripcion}
                onChange={(e)=>setEditarPuntoStock((p)=>({...p,descripcion:e.target.value}))}
              />
            </div>
            <div style={{display:"flex",gap:10,alignItems:"end"}}>
              <button type="submit" style={styles.button}>Guardar cambios</button>
              <button
                type="button"
                style={styles.outlineButton}
                onClick={()=>setEditarPuntoStock(null)}
              >
                Cancelar
              </button>
            </div>
          </form>
        )}
      </div>
    )}

    {mostrarNuevoProductoStock&&(
      <div style={{...styles.box,marginBottom:20}}>
        <div style={styles.pageHeaderSmall}>
          <div>
            <h2 style={{margin:0}}>Nuevo producto</h2>
            <p style={{color:"#64748b",margin:"6px 0 0"}}>
              Crea el producto dentro de Stock. Después podrás ingresarlo por compra,
              producción u otro ingreso.
            </p>
          </div>
          <button
            type="button"
            style={styles.outlineButton}
            onClick={()=>setMostrarNuevoProductoStock(false)}
          >
            Cerrar
          </button>
        </div>

        <form
          onSubmit={crearProductoDesdeStock}
          style={{...styles.filtersGrid,marginTop:18}}
        >
          <div style={styles.filterField}>
            <label style={styles.label}>Nombre *</label>
            <input
              style={styles.input}
              value={nuevoProductoStockForm.nombre}
              onChange={(e)=>setNuevoProductoStockForm((p)=>({...p,nombre:e.target.value}))}
            />
          </div>
          <div style={styles.filterField}>
            <label style={styles.label}>Código</label>
            <input
              style={styles.input}
              value={nuevoProductoStockForm.codigo}
              onChange={(e)=>setNuevoProductoStockForm((p)=>({...p,codigo:e.target.value}))}
            />
          </div>
          <div style={styles.filterField}>
            <label style={styles.label}>Precio</label>
            <input
              type="number"
              step="0.01"
              min="0"
              style={styles.input}
              value={nuevoProductoStockForm.precio}
              onChange={(e)=>setNuevoProductoStockForm((p)=>({...p,precio:e.target.value}))}
            />
          </div>
          <div style={styles.filterField}>
            <label style={styles.label}>Familia / categoría</label>
            <input
              style={styles.input}
              value={nuevoProductoStockForm.categoria}
              onChange={(e)=>setNuevoProductoStockForm((p)=>({...p,categoria:e.target.value}))}
              placeholder="Bebidas, Brunch, Golosinas, Helados..."
            />
          </div>
          <div style={styles.filterField}>
            <label style={styles.label}>Stock mínimo</label>
            <input
              type="number"
              min="0"
              step="1"
              style={styles.input}
              value={nuevoProductoStockForm.stock_minimo}
              onChange={(e)=>setNuevoProductoStockForm((p)=>({...p,stock_minimo:e.target.value}))}
            />
          </div>
          <div style={styles.filterField}>
            <label style={styles.label}>Ubicación inicial</label>
            <select
              style={styles.input}
              value={
                nuevoProductoStockForm.ubicacion_inicial||
                jornadaActiva?.punto_nombre||
                ""
              }
              onChange={(e)=>setNuevoProductoStockForm((p)=>({
                ...p,
                ubicacion_inicial:e.target.value
              }))}
            >
              {puntosOperacion.filter((p)=>p.activo!==false).map((p)=>(
                <option key={p.id} value={p.nombre}>{p.nombre}</option>
              ))}
            </select>
          </div>
          <div style={styles.filterField}>
            <label style={styles.label}>Cantidad inicial</label>
            <input
              type="number"
              min="0"
              step="1"
              style={styles.input}
              value={nuevoProductoStockForm.cantidad_inicial}
              onChange={(e)=>setNuevoProductoStockForm((p)=>({...p,cantidad_inicial:e.target.value}))}
            />
          </div>
          <div style={{...styles.filterField,gridColumn:"1 / -1"}}>
            <label style={styles.label}>Observación inicial</label>
            <input
              style={styles.input}
              value={nuevoProductoStockForm.observacion_inicial}
              onChange={(e)=>setNuevoProductoStockForm((p)=>({...p,observacion_inicial:e.target.value}))}
            />
          </div>
          <button type="submit" style={styles.button}>Crear producto</button>
        </form>
      </div>
    )}

    <div style={{...styles.box,marginBottom:20}}>
      <div style={styles.pageHeaderSmall}>
        <div>
          <h2 style={{margin:0}}>Movimiento de Stock</h2>
          <p style={{color:"#64748b",margin:"6px 0 0"}}>
            Selecciona primero si registrarás un ingreso o un egreso.
          </p>
        </div>
      </div>

      <div style={{
        display:"grid",
        gridTemplateColumns:"repeat(auto-fit,minmax(240px,1fr))",
        gap:16,
        marginTop:18
      }}>
        <button
          type="button"
          style={{
            ...styles.button,
            minHeight:82,
            fontSize:20,
            opacity:stockSeccion==="INGRESOS"?1:.82
          }}
          onClick={()=>cambiarSeccionStock("INGRESOS")}
        >
          INGRESOS
        </button>

        <button
          type="button"
          style={{
            ...styles.outlineButton,
            minHeight:82,
            fontSize:20,
            border:stockSeccion==="EGRESOS"
              ?"2px solid #dc2626"
              :"1px solid #cbd5e1",
            color:"#b91c1c"
          }}
          onClick={()=>cambiarSeccionStock("EGRESOS")}
        >
          EGRESOS
        </button>
      </div>
    </div>

    {stockSeccion==="INGRESOS"&&(
      <div style={{...styles.box,marginBottom:20}}>
        <h2 style={{marginTop:0}}>Tipo de ingreso</h2>

        <div style={styles.filterField}>
          <label style={styles.label}>Seleccionar *</label>
          <select
            style={styles.input}
            value={stockTipoIngreso}
            onChange={(e)=>cambiarTipoIngresoStock(e.target.value)}
          >
            <option value="">Seleccionar tipo de ingreso</option>
            <option value="COMPRA">1. Compras</option>
            <option value="PRODUCCION_COCINA">2. Producción cocina</option>
            <option value="TRANSFERENCIA_UBICACIONES">3. Transferencia entre ubicaciones</option>
            <option value="TRANSFERENCIA_LOCALES">4. Transferencia entre locales</option>
            <option value="OTROS">5. Otros</option>
          </select>
        </div>
      </div>
    )}

    {stockSeccion==="EGRESOS"&&(
      <div style={{...styles.box,marginBottom:20}}>
        <h2 style={{marginTop:0}}>Tipo de egreso</h2>
        <p style={{color:"#64748b"}}>
          Estos movimientos son salidas administrativas de inventario.
          <strong> No son ventas.</strong>
        </p>

        <div style={styles.filterField}>
          <label style={styles.label}>Seleccionar *</label>
          <select
            style={styles.input}
            value={stockTipoEgreso}
            onChange={(e)=>cambiarTipoEgresoStock(e.target.value)}
          >
            <option value="">Seleccionar tipo de egreso</option>
            <option value="BAJA">Bajas</option>
            <option value="CORTESIA">Cortesía</option>
          </select>
        </div>
      </div>
    )}

    {stockSeccion==="INGRESOS"&&stockTipoIngreso==="COMPRA"&&(
      <div style={{...styles.box,marginBottom:20}}>
        <h2 style={{marginTop:0}}>Compra a proveedor</h2>
        <div style={styles.filtersGrid}>
          <div style={styles.filterField}>
            <label style={styles.label}>Número de factura *</label>
            <input
              style={styles.input}
              value={stockCompraForm.numero_factura}
              onChange={(e)=>setStockCompraForm((p)=>({...p,numero_factura:e.target.value}))}
              placeholder="Ej. 001-001-000123456"
            />
          </div>

          <div style={styles.filterField}>
            <label style={styles.label}>Proveedor *</label>
            <select
              style={styles.input}
              value={stockCompraForm.proveedor_id}
              onChange={(e)=>setStockCompraForm((p)=>({
                ...p,
                proveedor_id:e.target.value,
                proveedor_nuevo:""
              }))}
            >
              <option value="">Seleccionar proveedor</option>
              {proveedoresStock.map((prov)=>(
                <option key={prov.id} value={prov.id}>
                  {prov.nombre}{prov.ruc?` - ${prov.ruc}`:""}
                </option>
              ))}
            </select>

            <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:8}}>
              <button
                type="button"
                style={styles.outlineButton}
                onClick={()=>document.getElementById("importar-proveedores-stock")?.click()}
                disabled={importandoProveedoresStock}
              >
                {importandoProveedoresStock?"Importando...":"Importar Excel proveedores"}
              </button>

              <button
                type="button"
                style={styles.outlineButton}
                onClick={descargarPlantillaProveedoresStock}
              >
                Descargar plantilla
              </button>

              <input
                id="importar-proveedores-stock"
                type="file"
                accept=".xlsx,.xls"
                onChange={importarProveedoresStockExcel}
                style={{display:"none"}}
              />
            </div>

            <div style={{fontSize:12,color:"#64748b",marginTop:6}}>
              Excel: NOMBRE | RUC_CEDULA
            </div>
          </div>

          <div style={{...styles.filterField,gridColumn:"1 / -1"}}>
            <label style={styles.label}>Observación</label>
            <input
              style={styles.input}
              value={stockCompraForm.observacion}
              onChange={(e)=>setStockCompraForm((p)=>({...p,observacion:e.target.value}))}
              placeholder="Observación opcional de la compra"
            />
          </div>
        </div>
      </div>
    )}

    {stockSeccion==="INGRESOS"&&stockTipoIngreso==="TRANSFERENCIA_UBICACIONES"&&(
      <div style={{...styles.box,marginBottom:20}}>
        <h2 style={{marginTop:0}}>Transferencia entre ubicaciones</h2>
        <div style={styles.filtersGrid}>
          <div style={styles.filterField}>
            <label style={styles.label}>Ubicación origen *</label>
            <select
              style={styles.input}
              value={stockOperacionForm.ubicacion_origen}
              onChange={(e)=>setStockOperacionForm((p)=>({
                ...p,
                ubicacion_origen:e.target.value,
                ubicacion_destino:
                  normalizarTexto(e.target.value)===
                  normalizarTexto(p.ubicacion_destino)
                    ? ""
                    : p.ubicacion_destino
              }))}
            >
              <option value="">Seleccionar ubicación</option>
              {(Array.isArray(puntosInventario)?puntosInventario:[])
                .map((ubicacion)=>normalizarUbicacionFrontend(
                  ubicacion,
                  obtenerInstitucionActivaId()
                ))
                .filter(Boolean)
                .filter((ubicacion,index,lista)=>lista.indexOf(ubicacion)===index)
                .map((ubicacion)=>(
                  <option key={`origen-${ubicacion}`} value={ubicacion}>
                    {ubicacion}
                  </option>
                ))}
            </select>
          </div>

          <div style={styles.filterField}>
            <label style={styles.label}>Ubicación destino *</label>
            <select
              style={styles.input}
              value={stockOperacionForm.ubicacion_destino}
              onChange={(e)=>setStockOperacionForm((p)=>({
                ...p,
                ubicacion_destino:e.target.value
              }))}
            >
              <option value="">Seleccionar ubicación</option>
              {(Array.isArray(puntosInventario)?puntosInventario:[])
                .map((ubicacion)=>normalizarUbicacionFrontend(
                  ubicacion,
                  obtenerInstitucionActivaId()
                ))
                .filter(Boolean)
                .filter((ubicacion,index,lista)=>lista.indexOf(ubicacion)===index)
                .filter((ubicacion)=>
                  normalizarTexto(ubicacion)!==
                  normalizarTexto(stockOperacionForm.ubicacion_origen)
                )
                .map((ubicacion)=>(
                  <option key={`destino-${ubicacion}`} value={ubicacion}>
                    {ubicacion}
                  </option>
                ))}
            </select>
          </div>
          <div style={{...styles.filterField,gridColumn:"1 / -1"}}>
            <label style={styles.label}>Observación *</label>
            <input
              style={styles.input}
              value={stockOperacionForm.observacion}
              onChange={(e)=>setStockOperacionForm((p)=>({...p,observacion:e.target.value}))}
              placeholder="Motivo de la transferencia"
            />
          </div>
        </div>
      </div>
    )}

    {stockSeccion==="INGRESOS"&&stockTipoIngreso==="TRANSFERENCIA_LOCALES"&&(
      <div style={{...styles.box,marginBottom:20}}>
        <h2 style={{marginTop:0}}>Transferencia entre locales</h2>
        <div style={styles.filtersGrid}>
          <div style={styles.filterField}>
            <label style={styles.label}>Local / institución destino *</label>
            <select
              style={styles.input}
              value={stockOperacionForm.institucion_destino_id}
              onChange={async(e)=>{
                const valor=e.target.value;
                setStockOperacionForm((p)=>({
                  ...p,
                  institucion_destino_id:valor,
                  punto_destino_id:""
                }));
                await cargarPuntosDestinoLocal(valor);
              }}
            >
              <option value="">Seleccionar local</option>
              {institucionesTransferencia
                .filter((i)=>Number(i.id)!==Number(obtenerInstitucionActivaId()))
                .map((i)=>(
                  <option key={i.id} value={i.id}>{i.nombre}</option>
                ))}
            </select>
          </div>

          <div style={styles.filterField}>
            <label style={styles.label}>Ubicación destino *</label>
            <select
              style={styles.input}
              value={stockOperacionForm.punto_destino_id}
              disabled={!stockOperacionForm.institucion_destino_id}
              onChange={(e)=>setStockOperacionForm((p)=>({
                ...p,
                punto_destino_id:e.target.value
              }))}
            >
              <option value="">Seleccionar ubicación</option>
              {puntosDestinoLocal.map((p)=>(
                <option key={p.id} value={p.id}>{p.nombre}</option>
              ))}
            </select>
          </div>

          <div style={{...styles.filterField,gridColumn:"1 / -1"}}>
            <label style={styles.label}>Observación *</label>
            <input
              style={styles.input}
              value={stockOperacionForm.observacion}
              onChange={(e)=>setStockOperacionForm((p)=>({...p,observacion:e.target.value}))}
              placeholder="Motivo / referencia de la transferencia"
            />
          </div>
        </div>
      </div>
    )}

    {stockSeccion==="INGRESOS"&&
      ["PRODUCCION_COCINA","OTROS"].includes(stockTipoIngreso)&&(
      <div style={{...styles.box,marginBottom:20}}>
        <h2 style={{marginTop:0}}>
          {stockTipoIngreso==="PRODUCCION_COCINA"
            ?"Producción cocina"
            :"Otros ingresos"}
        </h2>
        <div style={styles.filterField}>
          <label style={styles.label}>Observación *</label>
          <input
            style={styles.input}
            value={stockOperacionForm.observacion}
            onChange={(e)=>setStockOperacionForm((p)=>({...p,observacion:e.target.value}))}
            placeholder={
              stockTipoIngreso==="PRODUCCION_COCINA"
                ?"Ej. Producción del turno de cocina"
                :"Describe el motivo del ingreso"
            }
          />
        </div>
      </div>
    )}

    {stockSeccion==="EGRESOS"&&stockTipoEgreso&&(
      <div style={{...styles.box,marginBottom:20}}>
        <h2 style={{marginTop:0}}>
          {stockTipoEgreso==="CORTESIA"?"Cortesía":"Baja de inventario"}
        </h2>

        <div style={styles.filtersGrid}>
          {stockTipoEgreso==="CORTESIA"&&(
            <div style={styles.filterField}>
              <label style={styles.label}>¿A quién se entrega? *</label>
              <input
                style={styles.input}
                value={stockOperacionForm.destinatario_cortesia}
                onChange={(e)=>setStockOperacionForm((p)=>({
                  ...p,
                  destinatario_cortesia:e.target.value
                }))}
                placeholder="Nombre de la persona / institución"
              />
            </div>
          )}

          <div style={{
            ...styles.filterField,
            gridColumn:stockTipoEgreso==="CORTESIA"?"auto":"1 / -1"
          }}>
            <label style={styles.label}>
              {stockTipoEgreso==="CORTESIA"
                ?"¿Por qué se entrega? / Observación *"
                :"Motivo / Observación *"}
            </label>
            <input
              style={styles.input}
              value={stockOperacionForm.observacion}
              onChange={(e)=>setStockOperacionForm((p)=>({...p,observacion:e.target.value}))}
              placeholder={
                stockTipoEgreso==="CORTESIA"
                  ?"Ej. Invitado institucional, evento, atención..."
                  :"Describe la razón de la baja"
              }
            />
          </div>
        </div>
      </div>
    )}

    {(
      (stockSeccion==="INGRESOS"&&stockTipoIngreso)||
      (stockSeccion==="EGRESOS"&&stockTipoEgreso)
    )&&(
      <div style={{...styles.box,marginBottom:20}}>
        <div style={styles.pageHeaderSmall}>
          <div>
            <h2 style={{margin:0}}>Seleccionar productos</h2>
            <p style={{color:"#64748b",margin:"6px 0 0"}}>
              Busca por producto o filtra por familia. Puedes seleccionar varios
              productos y escribir cantidades de 100, 500, 1000 o las que necesites.
            </p>
          </div>
          <div style={{
            padding:"8px 12px",
            borderRadius:999,
            background:"#dcfce7",
            fontWeight:800
          }}>
            Seleccionados: {totalSeleccionadosOperacionStock()}
          </div>
        </div>

        <div style={{
          display:"flex",
          flexWrap:"wrap",
          gap:10,
          alignItems:"center",
          marginTop:14
        }}>
          <button
            type="button"
            style={{
              ...styles.button,
              padding:"10px 16px",
              minWidth:170
            }}
            onClick={seleccionarTodosProductosOperacionStock}
            disabled={productosOperacionStock.length===0}
          >
            Seleccionar todo ({productosOperacionStock.length})
          </button>

          <button
            type="button"
            style={{
              ...styles.outlineButton,
              padding:"10px 16px",
              minWidth:150
            }}
            onClick={quitarSeleccionProductosOperacionStock}
            disabled={
              productosOperacionStock.length===0 ||
              !productosOperacionStock.some((producto)=>
                Object.prototype.hasOwnProperty.call(
                  stockItemsOperacion,
                  String(producto.id)
                )
              )
            }
          >
            Quitar selección
          </button>

          {todosVisiblesSeleccionadosOperacionStock()&&(
            <span style={{
              fontSize:13,
              fontWeight:800,
              color:"#166534",
              background:"#dcfce7",
              borderRadius:999,
              padding:"7px 10px"
            }}>
              Todos los productos visibles están seleccionados
            </span>
          )}
        </div>

        <div style={{
          display:"grid",
          gridTemplateColumns:"minmax(240px,1fr) minmax(220px,320px)",
          gap:12,
          marginTop:18
        }}>
          <div style={styles.filterField}>
            <label style={styles.label}>Buscar producto</label>
            <input
              style={styles.input}
              value={stockBusquedaOperacion}
              onChange={(e)=>setStockBusquedaOperacion(e.target.value)}
              placeholder="Nombre, código o familia"
            />
          </div>

          <div style={styles.filterField}>
            <label style={styles.label}>Familia de producto</label>
            <select
              style={styles.input}
              value={stockFamiliaOperacion}
              onChange={(e)=>setStockFamiliaOperacion(e.target.value)}
            >
              <option value="TODAS">Todas las familias</option>
              {familiasOperacionStock.map((familia)=>(
                <option key={familia} value={familia}>{familia}</option>
              ))}
            </select>

            {stockSeccion==="INGRESOS"&&stockTipoIngreso==="COMPRA"&&(
              <>
                <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:8}}>
                  <button
                    type="button"
                    style={styles.outlineButton}
                    onClick={()=>document.getElementById("importar-familias-stock")?.click()}
                    disabled={importandoFamiliasStock}
                  >
                    {importandoFamiliasStock?"Importando...":"Importar Excel familias"}
                  </button>

                  <button
                    type="button"
                    style={styles.outlineButton}
                    onClick={descargarPlantillaFamiliasStock}
                  >
                    Descargar plantilla
                  </button>

                  <input
                    id="importar-familias-stock"
                    type="file"
                    accept=".xlsx,.xls"
                    onChange={importarFamiliasStockExcel}
                    style={{display:"none"}}
                  />
                </div>

                <div style={{fontSize:12,color:"#64748b",marginTop:6}}>
                  Excel: NOMBRE | CODIGO | MATERIA_PRIMA (SI/NO) | ESTADO
                </div>
              </>
            )}
          </div>
        </div>

        {esPantallaCompacta ? (
          <div
            style={{
              marginTop:16,
              display:"grid",
              gap:10,
              maxHeight:520,
              overflowY:"auto",
              overflowX:"hidden",
              WebkitOverflowScrolling:"touch",
              paddingRight:2
            }}
          >
            {productosOperacionStock.length===0 ? (
              <div
                style={{
                  ...styles.td,
                  border:"1px solid #e2e8f0",
                  borderRadius:12,
                  background:"#ffffff"
                }}
              >
                No hay productos para este filtro.
              </div>
            ) : (
              productosOperacionStock.map((producto)=>{
                const id=String(producto.id);
                const seleccionado=Object.prototype.hasOwnProperty.call(
                  stockItemsOperacion,id
                );
                const stockPunto=stockProductoEnPunto(
                  producto.id,
                  puntoInventarioSeleccionado||
                    localNuevaOrden||
                    "PRINCIPAL"
                );

                return (
                  <div
                    key={producto.id}
                    style={{
                      border:"1px solid #dbe4f0",
                      borderRadius:12,
                      padding:12,
                      background:"#ffffff",
                      boxSizing:"border-box",
                      width:"100%",
                      minWidth:0
                    }}
                  >
                    <div
                      style={{
                        display:"flex",
                        alignItems:"flex-start",
                        gap:10,
                        minWidth:0
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={seleccionado}
                        onChange={()=>toggleProductoOperacionStock(producto)}
                        style={{
                          width:22,
                          height:22,
                          marginTop:2,
                          flex:"0 0 auto"
                        }}
                      />

                      <div style={{flex:"1 1 auto",minWidth:0}}>
                        <div
                          style={{
                            fontWeight:900,
                            fontSize:16,
                            lineHeight:1.25,
                            overflowWrap:"anywhere"
                          }}
                        >
                          {producto.nombre}
                        </div>

                        <div
                          style={{
                            marginTop:5,
                            color:"#64748b",
                            fontSize:12,
                            lineHeight:1.35
                          }}
                        >
                          Código: {producto.codigo||"-"} · Familia:{" "}
                          {producto.categoria||"Sin familia"}
                        </div>
                      </div>
                    </div>

                    <div
                      style={{
                        display:"grid",
                        gridTemplateColumns:"minmax(0,1fr) minmax(110px,140px)",
                        gap:10,
                        alignItems:"end",
                        marginTop:12
                      }}
                    >
                      <div>
                        <div
                          style={{
                            fontSize:12,
                            color:"#64748b",
                            fontWeight:800,
                            marginBottom:5
                          }}
                        >
                          Stock en punto
                        </div>
                        <div
                          style={{
                            minHeight:44,
                            display:"flex",
                            alignItems:"center",
                            padding:"0 12px",
                            border:"1px solid #dbe4f0",
                            borderRadius:10,
                            background:"#f8fafc",
                            fontSize:18,
                            fontWeight:900
                          }}
                        >
                          {stockPunto}
                        </div>
                      </div>

                      <label
                        style={{
                          display:"grid",
                          gap:5,
                          fontSize:12,
                          fontWeight:900
                        }}
                      >
                        Cantidad
                        <input
                          type="number"
                          inputMode="numeric"
                          min="0"
                          max="9999"
                          step="1"
                          disabled={!seleccionado}
                          value={seleccionado?stockItemsOperacion[id]:""}
                          onChange={(e)=>{
                            const valor=String(e.target.value||"")
                              .replace(/[^0-9]/g,"")
                              .slice(0,4);

                            cambiarCantidadOperacionStock(
                              producto.id,
                              valor
                            );
                          }}
                          style={{
                            ...styles.input,
                            width:"100%",
                            minWidth:0,
                            boxSizing:"border-box",
                            padding:"10px 8px",
                            textAlign:"center",
                            fontSize:18,
                            fontWeight:900,
                            opacity:seleccionado?1:.5
                          }}
                          placeholder="0"
                        />
                      </label>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        ) : (
        <div style={{
          ...styles.tableWrap,
          marginTop:16,
          maxHeight:520,
          overflowY:"auto",
          overflowX:"hidden"
        }}>
          <table style={{
            ...styles.table,
            width:"100%",
            tableLayout:"fixed",
            minWidth:0
          }}>
            <thead>
              <tr>
                <th style={{...styles.th,width:56,textAlign:"center"}}>
                  Sel.
                </th>
                <th style={{...styles.th,width:"28%"}}>
                  Producto
                </th>
                <th style={{...styles.th,width:82}}>
                  Código
                </th>
                <th style={{...styles.th,width:90}}>
                  Familia
                </th>
                <th style={{
                  ...styles.th,
                  width:94,
                  whiteSpace:"normal",
                  lineHeight:1.15
                }}>
                  <div>Stock</div>
                  <div style={{fontSize:10,fontWeight:700}}>
                    {jornadaActiva?.punto_nombre||"punto"}
                  </div>
                </th>
                <th style={{...styles.th,width:82}}>
                  Cant.
                </th>
              </tr>
            </thead>
            <tbody>
              {productosOperacionStock.length===0?(
                <tr>
                  <td colSpan={6} style={styles.td}>
                    No hay productos para este filtro.
                  </td>
                </tr>
              ):(
                productosOperacionStock.map((producto)=>{
                  const id=String(producto.id);
                  const seleccionado=Object.prototype.hasOwnProperty.call(
                    stockItemsOperacion,id
                  );

                  return (
                    <tr key={producto.id}>
                      <td style={{
                        ...styles.td,
                        width:56,
                        textAlign:"center",
                        padding:"8px 4px"
                      }}>
                        <input
                          type="checkbox"
                          checked={seleccionado}
                          onChange={()=>toggleProductoOperacionStock(producto)}
                        />
                      </td>
                      <td style={{
                        ...styles.td,
                        fontWeight:800,
                        padding:"8px 6px",
                        overflow:"hidden",
                        textOverflow:"ellipsis"
                      }}>
                        {producto.nombre}
                      </td>
                      <td style={{
                        ...styles.td,
                        padding:"8px 5px",
                        overflow:"hidden",
                        textOverflow:"ellipsis"
                      }}>
                        {producto.codigo||"-"}
                      </td>
                      <td style={{
                        ...styles.td,
                        padding:"8px 5px",
                        overflow:"hidden",
                        textOverflow:"ellipsis"
                      }}>
                        {producto.categoria||"Sin familia"}
                      </td>
                      <td style={{
                        ...styles.td,
                        padding:"8px 5px",
                        textAlign:"center",
                        fontWeight:800
                      }}>
                        {stockProductoEnPunto(
                          producto.id,
                          puntoInventarioSeleccionado||
                            localNuevaOrden||
                            "PRINCIPAL"
                        )}
                      </td>
                      <td style={{
                        ...styles.td,
                        width:82,
                        padding:"8px 4px",
                        textAlign:"center"
                      }}>
                        <input
                          type="number"
                          min="0"
                          max="9999"
                          step="1"
                          disabled={!seleccionado}
                          value={seleccionado?stockItemsOperacion[id]:""}
                          onChange={(e)=>{
                            const valor=String(e.target.value||"")
                              .replace(/[^0-9]/g,"")
                              .slice(0,4);

                            cambiarCantidadOperacionStock(
                              producto.id,
                              valor
                            );
                          }}
                          style={{
                            ...styles.input,
                            width:68,
                            minWidth:68,
                            maxWidth:68,
                            padding:"8px 6px",
                            textAlign:"center",
                            opacity:seleccionado?1:.5
                          }}
                          placeholder="0"
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        )}
        <div style={{
          display:"flex",
          justifyContent:"flex-end",
          gap:12,
          marginTop:18
        }}>
          <button
            type="button"
            style={styles.outlineButton}
            onClick={limpiarOperacionStock}
          >
            Limpiar
          </button>
          <button
            type="button"
            style={styles.button}
            onClick={prepararConfirmacionOperacionStock}
          >
            Guardar y revisar
          </button>
        </div>
      </div>
    )}

    {stockConfirmacion&&(
      <div
        id="stock-confirmacion-panel"
        style={{
          position:"absolute",
          top:0,
          left:0,
          width:"100%",
          minHeight:"100%",
          zIndex:100005,
          background:"rgba(15,23,42,.68)",
          display:"flex",
          alignItems:"flex-start",
          justifyContent:"center",
          padding:"28px 16px",
          boxSizing:"border-box"
        }}
      >
        <div style={{
          width:"min(950px,96vw)",
          maxHeight:"88vh",
          overflowY:"auto",
          background:"#fff",
          borderRadius:18,
          padding:24,
          boxShadow:"0 22px 60px rgba(15,23,42,.30)"
        }}>
          <div style={{
            display:"flex",
            justifyContent:"space-between",
            alignItems:"flex-start",
            gap:12,
            flexWrap:"wrap"
          }}>
            <div>
              <h2 style={{margin:"0 0 6px"}}>
                Confirmar movimiento de Stock
              </h2>
              <p style={{color:"#64748b",margin:0}}>
                Revisa el detalle antes de afectar las existencias.
              </p>
            </div>
          </div>

          <div style={{
            display:"grid",
            gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",
            gap:10,
            margin:"18px 0"
          }}>
            <div style={styles.statCard}>
              <span>Movimiento</span>
              <strong>{stockConfirmacion.grupo}</strong>
            </div>

            <div style={styles.statCard}>
              <span>Tipo</span>
              <strong>
                {String(stockConfirmacion.tipo)
                  .split("_")
                  .join(" ")}
              </strong>
            </div>

            <div style={styles.statCard}>
              <span>Ubicación</span>
              <strong>
                {stockConfirmacion.tipo==="TRANSFERENCIA_UBICACIONES"
                  ? `${stockConfirmacion.ubicacion_origen||"-"} → ${stockConfirmacion.ubicacion_destino||"-"}`
                  : (
                      puntoInventarioSeleccionado||
                      localNuevaOrden||
                      "-"
                    )}
              </strong>
            </div>

            <div style={styles.statCard}>
              <span>Operador</span>
              <strong>
                {jornadaActiva?.usuario_nombre||
                 jornadaActiva?.usuario_correo||
                 usuario?.nombre||
                 usuario?.correo||
                 "-"}
              </strong>
            </div>

            <div style={styles.statCard}>
              <span>Contexto</span>
              <strong>Sin jornada</strong>
            </div>

            <div style={styles.statCard}>
              <span>Productos</span>
              <strong>{stockConfirmacion.items?.length||0}</strong>
            </div>
          </div>

          {stockConfirmacion.tipo==="COMPRA"&&(
            <div style={{
              marginBottom:16,
              padding:12,
              background:"#f8fafc",
              borderRadius:10
            }}>
              <strong>Factura:</strong>{" "}
              {stockCompraForm.numero_factura||"-"}
              <br/>
              <strong>Proveedor:</strong>{" "}
              {proveedoresStock.find(
                (p)=>Number(p.id)===Number(stockCompraForm.proveedor_id)
              )?.nombre||
                stockCompraForm.proveedor_nuevo||
                "-"}
            </div>
          )}

          {stockConfirmacion.tipo==="CORTESIA"&&(
            <div style={{
              marginBottom:16,
              padding:12,
              background:"#fff7ed",
              borderRadius:10
            }}>
              <strong>Destinatario:</strong>{" "}
              {stockOperacionForm.destinatario_cortesia||"-"}
            </div>
          )}

          {String(
            stockConfirmacion.tipo==="COMPRA"
              ? stockCompraForm.observacion||""
              : stockOperacionForm.observacion||""
          ).trim()&&(
            <div style={{
              marginBottom:16,
              padding:12,
              border:"1px solid #e2e8f0",
              borderRadius:10,
              background:"#f8fafc"
            }}>
              <strong>Observación:</strong>{" "}
              {stockConfirmacion.tipo==="COMPRA"
                ? stockCompraForm.observacion
                : stockOperacionForm.observacion}
            </div>
          )}

          <div style={styles.tableWrap}>
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>Producto</th>
                  <th style={styles.th}>Código</th>
                  <th style={styles.th}>Familia</th>
                  <th style={styles.th}>Cantidad</th>
                </tr>
              </thead>

              <tbody>
                {(stockConfirmacion.items||[]).map((item)=>{
                  const producto=productos.find(
                    (p)=>Number(p.id)===Number(item.producto_id)
                  );

                  return(
                    <tr key={item.producto_id}>
                      <td style={{
                        ...styles.td,
                        fontWeight:800
                      }}>
                        {producto?.nombre||
                          `Producto #${item.producto_id}`}
                      </td>

                      <td style={styles.td}>
                        {producto?.codigo||"-"}
                      </td>

                      <td style={styles.td}>
                        {producto?.categoria||"-"}
                      </td>

                      <td style={{
                        ...styles.td,
                        fontWeight:900,
                        fontSize:18
                      }}>
                        {item.cantidad}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div style={{
            display:"flex",
            justifyContent:"flex-end",
            gap:12,
            marginTop:20,
            flexWrap:"wrap"
          }}>
            <button
              type="button"
              style={styles.outlineButton}
              disabled={guardandoStockOperacion}
              onClick={()=>{
                setGuardandoStockOperacion(false);
                setStockConfirmacion(null);
              }}
            >
              Volver
            </button>

            <button
              type="button"
              style={{
                ...styles.button,
                background:"#2563eb",
                minWidth:210
              }}
              disabled={guardandoStockOperacion}
              onClick={()=>confirmarOperacionStockNueva()}
            >
              {guardandoStockOperacion
                ?"Guardando..."
                :"Confirmar movimiento"}
            </button>
          </div>
        </div>
      </div>
    )}

    {stockResultado&&(
      <div
        id="stock-resultado-panel"
        style={{
          position:"absolute",
          top:0,
          left:0,
          width:"100%",
          minHeight:"100%",
          zIndex:100006,
          background:"rgba(15,23,42,.68)",
          display:"flex",
          alignItems:"flex-start",
          justifyContent:"center",
          padding:"28px 16px",
          boxSizing:"border-box"
        }}
      >
        <div style={{
          width:"min(1050px,96vw)",
          maxHeight:"90vh",
          overflowY:"auto",
          background:"#fff",
          borderRadius:18,
          padding:24,
          boxShadow:"0 22px 60px rgba(15,23,42,.30)"
        }}>
          <div style={{
            display:"flex",
            justifyContent:"space-between",
            alignItems:"flex-start",
            gap:12,
            flexWrap:"wrap",
            marginBottom:12
          }}>
            <div>
              <h2 style={{margin:"0 0 6px"}}>
                Stock actualizado correctamente
              </h2>
              <p style={{margin:0,color:"#64748b"}}>
                Estos son los productos que fueron actualizados.
              </p>
            </div>

            <div style={{
              padding:"8px 12px",
              borderRadius:999,
              background:"#dcfce7",
              color:"#166534",
              fontWeight:900
            }}>
              ✓ GUARDADO
            </div>
          </div>

          <div style={{
            display:"grid",
            gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",
            gap:10,
            margin:"18px 0"
          }}>
            <div style={styles.statCard}>
              <span>Tipo</span>
              <strong>
                {String(stockResultado.tipo||"")
                  .split("_")
                  .join(" ")}
              </strong>
            </div>

            <div style={styles.statCard}>
              <span>Ubicación</span>
              <strong>{stockResultado.ubicacion||"-"}</strong>
            </div>

            <div style={styles.statCard}>
              <span>Operador</span>
              <strong>{stockResultado.operador||"-"}</strong>
            </div>

            <div style={styles.statCard}>
              <span>Productos actualizados</span>
              <strong>
                {Number(stockResultado.total_productos||0)}
              </strong>
            </div>
          </div>

          <div style={styles.tableWrap}>
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>Producto</th>
                  <th style={styles.th}>Código</th>
                  <th style={styles.th}>Familia</th>
                  <th style={styles.th}>
                    Cantidad actualizada
                  </th>
                  <th style={styles.th}>
                    Stock final
                  </th>
                </tr>
              </thead>

              <tbody>
                {(stockResultado.items||[]).map(
                  (item,index)=>(
                    <tr key={`${item.producto_id}-${index}`}>
                      <td style={{
                        ...styles.td,
                        fontWeight:800
                      }}>
                        {item.nombre}
                      </td>

                      <td style={styles.td}>
                        {item.codigo||"-"}
                      </td>

                      <td style={styles.td}>
                        {item.familia||"-"}
                      </td>

                      <td style={{
                        ...styles.td,
                        fontWeight:900,
                        fontSize:18
                      }}>
                        {item.cantidad_texto}
                      </td>

                      <td style={{
                        ...styles.td,
                        fontWeight:900,
                        fontSize:18,
                        color:"#166534"
                      }}>
                        {Number(item.stock_final||0)}
                      </td>
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>

          <div style={{
            marginTop:18,
            display:"flex",
            justifyContent:"flex-end"
          }}>
            <button
              type="button"
              style={{
                ...styles.button,
                background:"#2563eb",
                minWidth:180
              }}
              onClick={()=>setStockResultado(null)}
            >
              Aceptar
            </button>
          </div>
        </div>
      </div>
    )}

    <div style={styles.box}>
      <div style={styles.pageHeaderSmall}>
        <div>
          <h2 style={{margin:0}}>Existencias actuales</h2>
          <p style={{color:"#64748b",margin:"6px 0 0"}}>
            Consulta del stock disponible por punto. Las ventas siguen su flujo
            independiente y no se registran como egresos manuales de Stock.
          </p>
        </div>

        {Number(obtenerInstitucionActivaId()) === 2 &&
          stockUbicacionConsulta === "KIOSKO" &&
          ["SUPER_ADMIN","ADMIN"].includes(rolActual) && (() => {
          const visibles = productos.filter(p=>p?.activo!==false)
            .filter(p=>existenciasInventario.some(e=>
              Number(e.producto_id)===Number(p.id) &&
              normalizarUbicacionFrontend(e.ubicacion,2)==="KIOSKO"))
            .filter(p=>{
              const buscar=normalizarTexto(busquedaInventario).toLowerCase();
              return !buscar || normalizarTexto([p.nombre,p.codigo,p.categoria,p.familia].join(' ')).toLowerCase().includes(buscar);
            }).map(p=>Number(p.id));
          const marcados=visibles.length>0 && visibles.every(id=>productosStockSeleccionadosBorrar.includes(id));
          return <div style={styles.headerActions}>
            <button type="button" style={styles.outlineButton} disabled={encerandoPuntoSeguro||visibles.length===0}
              onClick={()=>setProductosStockSeleccionadosBorrar(prev=>{
                const set=new Set(prev.map(Number));
                visibles.forEach(id=>marcados?set.delete(id):set.add(id));
                return Array.from(set);
              })}>{marcados?'Quitar selección':'Seleccionar todo (visible)'}</button>
            <button type="button" style={styles.outlineButton}
              disabled={encerandoPuntoSeguro||productosStockSeleccionadosBorrar.length===0}
              onClick={()=>encerarKioskoSeguro({ids:productosStockSeleccionadosBorrar})}>
              Encerar seleccionados ({productosStockSeleccionadosBorrar.length})
            </button>
            <button type="button" style={{...styles.outlineButton,borderColor:'#dc2626',color:'#991b1b'}}
              disabled={encerandoPuntoSeguro}
              onClick={()=>encerarKioskoSeguro({todos:true})}>
              {encerandoPuntoSeguro?'Procesando...':'Encerar TODO KIOSKO'}
            </button>
          </div>;
        })()}
        {["SUPER_ADMIN","ADMIN"].includes(rolActual) &&
          Number(obtenerInstitucionActivaId())!==2 && (() => {
          const textoBusquedaStock=String(busquedaInventario||"")
            .trim()
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g,"");

          const visibles = productos
            .filter((p)=>p?.activo!==false)
            .filter((p)=>{
              if(!textoBusquedaStock) return true;
              const contenido=[
                p?.nombre,
                p?.codigo,
                p?.categoria,
                p?.familia,
              ]
                .map((valor)=>String(valor||"")
                  .toLowerCase()
                  .normalize("NFD")
                  .replace(/[\u0300-\u036f]/g,""))
                .join(" ");
              return contenido.includes(textoBusquedaStock);
            })
            .map((p)=>Number(p.id));

          const todosMarcados =
            visibles.length > 0 &&
            visibles.every((id) =>
              productosStockSeleccionadosBorrar.includes(id)
            );

          return (
            <div style={styles.headerActions}>
              <button
                type="button"
                style={styles.outlineButton}
                disabled={eliminandoProductosPrueba || visibles.length === 0}
                onClick={() =>
                  setProductosStockSeleccionadosBorrar((actual) => {
                    const actuales = new Set((actual || []).map(Number));

                    if (todosMarcados) {
                      visibles.forEach((id) => actuales.delete(id));
                    } else {
                      visibles.forEach((id) => actuales.add(id));
                    }

                    return Array.from(actuales);
                  })
                }
              >
                {todosMarcados ? "Quitar selección" : "Seleccionar todo"}
              </button>

              <button
                type="button"
                style={{
                  ...styles.outlineButton,
                  padding:"7px 10px",
                  minWidth:44,
                  fontSize:13,
                  whiteSpace:"nowrap",
                }}
                disabled={
                  eliminandoProductosPrueba ||
                  productosStockSeleccionadosBorrar.length === 0
                }
                onClick={encerarStockSeleccionadosAdmin}
                title={`Encerar ${productosStockSeleccionadosBorrar.length} producto(s) seleccionado(s)`}
              >
                ✏️ Encerar {productosStockSeleccionadosBorrar.length}
              </button>

              <button
                type="button"
                style={{
                  ...styles.deleteIconButton,
                  padding:"7px 9px",
                  minWidth:40,
                  fontSize:16,
                  lineHeight:1,
                }}
                disabled={
                  eliminandoProductosPrueba ||
                  productosStockSeleccionadosBorrar.length === 0
                }
                onClick={eliminarProductosStockSeleccionados}
                title={`Eliminar ${productosStockSeleccionadosBorrar.length} producto(s) seleccionado(s)`}
                aria-label="Eliminar productos seleccionados de stock"
              >
                🗑️ {productosStockSeleccionadosBorrar.length}
              </button>
            </div>
          );
        })()}
      </div>

      <div
        style={{
          marginTop:16,
          marginBottom:12,
          display:"flex",
          gap:10,
          alignItems:"center",
          flexWrap:"wrap",
        }}
      >
        <input
          type="search"
          value={busquedaInventario}
          onChange={(e)=>setBusquedaInventario(e.target.value)}
          placeholder="Buscar producto por nombre, código o familia..."
          style={{
            ...styles.input,
            maxWidth:520,
            minWidth:280,
            background:"#ffffff",
          }}
        />
        {busquedaInventario && (
          <button
            type="button"
            style={styles.outlineButton}
            onClick={()=>setBusquedaInventario("")}
          >
            Limpiar búsqueda
          </button>
        )}
      </div>

      {Number(obtenerInstitucionActivaId()) === 2 && (
        <div style={{display:"flex",flexWrap:"wrap",gap:12,alignItems:"center",padding:12,
          border:"1px solid #bfdbfe",borderRadius:10,background:"#eff6ff",marginTop:12}}>
          <label htmlFor="pensionado-punto-consulta-stock" style={{fontWeight:800}}>
            Consultar existencias del punto:
          </label>
          <select id="pensionado-punto-consulta-stock" style={styles.input}
            value={stockUbicacionConsulta}
            onChange={(e)=>{
              setStockUbicacionConsulta(e.target.value);
              setProductosStockSeleccionadosBorrar([]);
            }}>
            <option value="BAR PRINCIPAL">BAR PRINCIPAL</option>
            <option value="KIOSKO">KIOSKO</option>
          </select>
          <span style={{fontSize:12,color:"#1e40af"}}>
            Consulta por punto. No cambia el punto de venta ni modifica cantidades.
            El encerado masivo actual no está habilitado aquí porque afecta todos los puntos.
          </span>
        </div>
      )}
      <div style={{...styles.tableWrap,marginTop:16}}>
        <table style={styles.table}>
          <thead>
            <tr>
              {["SUPER_ADMIN","ADMIN"].includes(rolActual) &&
                (Number(obtenerInstitucionActivaId())!==2 || stockUbicacionConsulta==="KIOSKO") && (
                <th style={styles.th}>Seleccionar</th>
              )}
              <th style={styles.th}>Producto</th>
              <th style={styles.th}>Código</th>
              <th style={styles.th}>Familia</th>
              <th style={styles.th}>Stock por puntos</th>
              <th style={styles.th}>Total</th>
              {["SUPER_ADMIN","ADMIN"].includes(rolActual) &&
                (Number(obtenerInstitucionActivaId())!==2 || stockUbicacionConsulta==="KIOSKO") && (
                <th style={styles.th}>Acción</th>
              )}
            </tr>
          </thead>
          <tbody>
            {productos
              .filter((p)=>p?.activo!==false)
              .filter((p)=>Number(obtenerInstitucionActivaId())!==2 ||
                existenciasInventario.some((e)=>
                  Number(e.producto_id)===Number(p.id) &&
                  normalizarUbicacionFrontend(e.ubicacion,2)===stockUbicacionConsulta
                ))
              .filter((p)=>{
                const texto=String(busquedaInventario||"")
                  .trim()
                  .toLowerCase()
                  .normalize("NFD")
                  .replace(/[\u0300-\u036f]/g,"");
                if(!texto) return true;
                const contenido=[
                  p?.nombre,
                  p?.codigo,
                  p?.categoria,
                  p?.familia,
                ]
                  .map((valor)=>String(valor||"")
                    .toLowerCase()
                    .normalize("NFD")
                    .replace(/[\u0300-\u036f]/g,""))
                  .join(" ");
                return contenido.includes(texto);
              })
              .map((producto)=>{
                const existencias=existenciasInventario.filter(
                  (e)=>Number(e.producto_id)===Number(producto.id) &&
                    (Number(obtenerInstitucionActivaId())!==2 ||
                      normalizarUbicacionFrontend(e.ubicacion,2)===stockUbicacionConsulta)
                );
                const total=existencias.reduce(
                  (s,e)=>s+Number(e.stock||0),
                  0
                );

                return (
                  <tr key={producto.id}>
                    {["SUPER_ADMIN","ADMIN"].includes(rolActual) &&
                (Number(obtenerInstitucionActivaId())!==2 || stockUbicacionConsulta==="KIOSKO") && (
                      <td style={styles.td}>
                        <input
                          type="checkbox"
                          checked={productosStockSeleccionadosBorrar.includes(
                            Number(producto.id)
                          )}
                          onChange={(e) =>
                            alternarSeleccionId(
                              setProductosStockSeleccionadosBorrar,
                              producto.id,
                              e.target.checked
                            )
                          }
                          title={`Seleccionar ${producto.nombre}`}
                        />
                      </td>
                    )}
                    <td style={{...styles.td,fontWeight:800}}>
                      {producto.nombre}
                    </td>
                    <td style={styles.td}>{producto.codigo||"-"}</td>
                    <td style={styles.td}>{producto.categoria||"-"}</td>
                    <td style={styles.td}>
                      {existencias.length
                        ? existencias
                            .map(
                              (e)=>`${e.ubicacion}: ${Number(e.stock||0)}`
                            )
                            .join(" | ")
                        : "Sin existencias"}
                    </td>
                    <td style={{...styles.td,fontWeight:900}}>
                      {total}
                    </td>
                    {["SUPER_ADMIN","ADMIN"].includes(rolActual) &&
                (Number(obtenerInstitucionActivaId())!==2 || stockUbicacionConsulta==="KIOSKO") && (
                      <td style={styles.td}>
                        <button
                          type="button"
                          onClick={() => Number(obtenerInstitucionActivaId()) === 2 ? encerarKioskoSeguro({ids:[Number(producto.id)]}) : encerarStockProductoAdmin(producto)}
                          disabled={total === 0}
                          style={{
                            ...styles.outlineButton,
                            padding:"7px 10px",
                            fontSize:13,
                            whiteSpace:"nowrap",
                            opacity:total===0?0.5:1,
                          }}
                          title={
                            total === 0
                              ? "El producto ya está en cero"
                              : `Encerar ${producto.nombre} únicamente en ${Number(obtenerInstitucionActivaId())===2?"KIOSKO":"todos los puntos"}`
                          }
                        >
                          ✏️ Encerar
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
    </div>
  </>
)}
       {vista === "recargas" && (
  <>
    <div style={styles.pageHeader}>
      <div>
        <h1 style={styles.dashboardTitle}>Recargas</h1>
        <p style={styles.dashboardSubtitle}>
          Acredita saldo al alumno mediante efectivo o transferencia
        </p>
      </div>

      <button
        style={styles.refreshButton}
        onClick={async () => {
          await cargarRecargas();
          await cargarAlumnos();
          await cargarCuentasBancarias();
        }}
      >
        Actualizar
      </button>
    </div>

    {/* NUEVA RECARGA */}

    {puede("recargas.gestionar") && (
    <div style={styles.box}>
      <div style={styles.pageHeaderSmall}>
        <div>
          <h3 style={{ margin: 0 }}>Realizar recarga</h3>
          <p style={{ margin: "6px 0 0", color: "#64748b" }}>
            El valor se acredita inmediatamente. En transferencia selecciona la cuenta receptora y registra el comprobante.
          </p>
        </div>
      </div>

      <form onSubmit={crearRecarga}>
        <div style={styles.filtersGridPaymon}>
          <div style={styles.filterField}>
            <label style={styles.filterLabelTop}>Alumno *</label>
            <select
              value={recargaForm.alumno_id}
              onChange={(e) =>
                setRecargaForm({
                  ...recargaForm,
                  alumno_id: e.target.value,
                })
              }
              style={styles.input}
              required
            >
              <option value="">Seleccionar alumno</option>
              {alumnosActivos.map((alumno) => (
                <option key={alumno.id} value={alumno.id}>
                  {obtenerNombreAlumno(alumno)}
                  {alumno.curso ? ` - ${alumno.curso}` : ""}
                  {alumno.paralelo ? ` ${alumno.paralelo}` : ""}
                </option>
              ))}
            </select>
          </div>

          <div style={styles.filterField}>
            <label style={styles.filterLabelTop}>Valor de recarga / pago *</label>
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={recargaForm.monto}
              onChange={(e) =>
                setRecargaForm({
                  ...recargaForm,
                  monto: e.target.value,
                })
              }
              style={styles.input}
              placeholder="0.00"
              required
            />
          </div>

          <div style={styles.filterField}>
            <label style={styles.filterLabelTop}>Método de recarga</label>
            <select
              value={recargaForm.metodo_pago}
              onChange={(e) =>
                setRecargaForm({
                  ...recargaForm,
                  metodo_pago: e.target.value,
                  numero_comprobante: "",
                                                    })
              }
              style={styles.input}
            >
              <option value="EFECTIVO">Efectivo</option>
              <option value="TRANSFERENCIA">Transferencia</option>
            </select>
          </div>

          {recargaForm.metodo_pago === "TRANSFERENCIA" && (
            <>
              <div style={styles.filterField}>
                <label style={styles.filterLabelTop}>
                  No. comprobante *
                </label>
                <input
                  type="text"
                  value={recargaForm.numero_comprobante}
                  onChange={(e) =>
                    setRecargaForm({
                      ...recargaForm,
                      numero_comprobante: e.target.value,
                    })
                  }
                  style={styles.input}
                  placeholder="Ej. 458963214"
                  maxLength={100}
                  required
                />
              </div>

              <div style={styles.filterField}>
                <label style={styles.filterLabelTop}>
                  Fecha en que realizó la transferencia *
                </label>
                <input
                  type="date"
                  value={recargaForm.fecha_transferencia || ""}
                  onChange={(e) =>
                    setRecargaForm({
                      ...recargaForm,
                      fecha_transferencia: e.target.value,
                    })
                  }
                  style={styles.input}
                  required
                />
              </div>
            </>
          )}

          <div style={styles.filterField}>
            <label style={styles.filterLabelTop}>Observación</label>
            <input
              type="text"
              value={recargaForm.observacion}
              onChange={(e) =>
                setRecargaForm({
                  ...recargaForm,
                  observacion: e.target.value,
                })
              }
              style={styles.input}
              placeholder="Observación opcional"
              maxLength={500}
            />
          </div>
        </div>

        <div style={styles.filterButtons}>
          <button type="submit" style={styles.button}>
            Registrar recarga
          </button>

          <button
            type="button"
            style={styles.outlineButton}
            onClick={limpiarFormularioRecarga}
          >
            Limpiar
          </button>
        </div>
      </form>

      <div
        style={{
          marginTop: 18,
          padding: 14,
          borderRadius: 9,
          background: "#eff6ff",
          color: "#1e3a8a",
        }}
      >
        <strong>Detalle:</strong> en efectivo se acredita el valor
        directamente. En transferencia, selecciona el banco donde se hizo el pago
        del colegio y registra el número de comprobante.
      </div>
    </div>
    )}

    <div style={{ height: 20 }} />

    {/* FILTROS */}

    <div style={styles.box}>
      <div style={styles.filtersGridPaymon}>

        <div style={styles.filterFieldWide}>
          <label style={styles.filterLabelTop}>Buscar recarga</label>
          <input
            type="text"
            value={recargasFiltros.texto}
            onChange={(e) =>
              setRecargasFiltros({
                ...recargasFiltros,
                texto: e.target.value,
              })
            }
            style={styles.searchInput}
            placeholder="Orden #, nombre, comprobante..."
          />
        </div>

        <div style={styles.filterField}>
          <label style={styles.filterLabelTop}>Fecha inicial</label>
          <input
            type="date"
            value={recargasFiltros.fecha_inicio}
            onChange={(e) =>
              setRecargasFiltros({
                ...recargasFiltros,
                fecha_inicio: e.target.value,
              })
            }
            style={styles.input}
          />
        </div>

        <div style={styles.filterField}>
          <label style={styles.filterLabelTop}>Fecha final</label>
          <input
            type="date"
            value={recargasFiltros.fecha_fin}
            min={recargasFiltros.fecha_inicio || undefined}
            onChange={(e) =>
              setRecargasFiltros({
                ...recargasFiltros,
                fecha_fin: e.target.value,
              })
            }
            style={styles.input}
          />
        </div>

        <div style={styles.filterField}>
          <label style={styles.filterLabelTop}>Forma de pago</label>
          <select
            value={recargasFiltros.metodo_pago}
            onChange={(e) =>
              setRecargasFiltros({
                ...recargasFiltros,
                metodo_pago: e.target.value,
              })
            }
            style={styles.input}
          >
            <option value="todas">Todas</option>
            <option value="EFECTIVO">Efectivo</option>
            <option value="TRANSFERENCIA">Transferencia</option>
          </select>
        </div>

      </div>

      <div style={styles.filterButtons}>
        <button
          type="button"
          style={styles.button}
          onClick={() => {
            if (
              recargasFiltros.fecha_inicio &&
              recargasFiltros.fecha_fin &&
              recargasFiltros.fecha_fin < recargasFiltros.fecha_inicio
            ) {
              alert("La fecha final no puede ser anterior a la fecha inicial.");
              return;
            }

            // Los filtros ya se aplican sobre recargasFiltradas;
            // este botón confirma explícitamente la consulta solicitada.
            setRecargasFiltros({ ...recargasFiltros });
          }}
        >
          Consultar
        </button>

        <button
          type="button"
          style={styles.outlineButton}
          onClick={limpiarFiltrosRecargas}
        >
          Borrar filtros
        </button>
      </div>
    </div>

    <div style={{ height: 20 }} />

    {/* TOTAL */}

    <div style={styles.paymonTotalWrap}>
      <span style={styles.paymonTotalLabel}>
        Total recargas: {formatearMoneda(totalRecargasVista)}
      </span>
    </div>

    <div style={{ height: 20 }} />

    {/* TABLA */}

    <div style={styles.box}>

      <div style={styles.pageHeaderSmall}>

        <div>
          <h3 style={{ margin: 0 }}>
            Historial de recargas
          </h3>
        </div>

        <div style={styles.headerActions}>

          <span style={styles.recordsBadge}>
            {recargasFiltradas.length} registros
          </span>

          {["SUPER_ADMIN","ADMIN"].includes(rolActual) && (
            <>
              <button
                type="button"
                style={styles.outlineButton}
                disabled={eliminandoPruebas || recargasFiltradas.length === 0}
                onClick={() =>
                  setRecargasSeleccionadasBorrar(
                    recargasSeleccionadasBorrar.length === recargasFiltradas.length
                      ? []
                      : recargasFiltradas.map((r) => String(r.id))
                  )
                }
              >
                {recargasSeleccionadasBorrar.length === recargasFiltradas.length && recargasFiltradas.length > 0
                  ? "Quitar selección"
                  : "Seleccionar todo"}
              </button>
              <button
                type="button"
                style={{
                  ...styles.deleteIconButton,
                  padding: "7px 9px",
                  minWidth: 46,
                  fontSize: 16,
                  lineHeight: 1,
                  fontWeight: 800,
                }}
                disabled={anulandoRecargas || recargasSeleccionadasBorrar.length === 0}
                onClick={() => eliminarRecargasSeleccionadas()}
                title={`Eliminar ${recargasSeleccionadasBorrar.length} recarga(s) seleccionada(s)`}
                aria-label="Eliminar recargas seleccionadas"
              >
                {anulandoRecargas
                  ? "..."
                  : `🗑️ ${recargasSeleccionadasBorrar.length}`}
              </button>
              <button
                type="button"
                style={styles.outlineButton}
                disabled={
                  corrigiendoMontoRecarga ||
                  recargasSeleccionadasBorrar.length !== 1 ||
                  !String(recargasSeleccionadasBorrar[0] || "").startsWith("A-")
                }
                onClick={() => corregirMontoRecargaSeleccionada()}
                title="Corregir únicamente el monto de una recarga de alumno"
              >
                {corrigiendoMontoRecarga ? "Corrigiendo..." : "Corregir monto"}
              </button>
            </>
          )}

          <button
            type="button"
            style={styles.exportButton}
            onClick={exportarRecargasExcel}
          >
            Exportar
          </button>

        </div>

      </div>

      {recargasFiltradas.length === 0 ? (
        <p>No hay recargas para los filtros seleccionados.</p>
      ) : (

        <div style={styles.tableWrap}>

          <table style={styles.table}>

            <thead>
              <tr>
                {["SUPER_ADMIN","ADMIN"].includes(rolActual) && (
                  <th style={styles.th}>Seleccionar</th>
                )}
                <th style={styles.th}>Orden</th>
                <th style={styles.th}>Fecha</th>
                <th style={styles.th}>Nombre</th>
                <th style={styles.th}>Entregado</th>
                <th style={styles.th}>Recargado</th>
                <th style={styles.th}>Operador</th>
                <th style={styles.th}>Tipo</th>
                <th style={styles.th}>Estado</th>
                <th style={styles.th}>No. comprobante</th>
                <th style={styles.th}>Banco</th>
                <th style={styles.th}>Observación</th>
              </tr>
            </thead>

            <tbody>

              {recargasFiltradas.map((r) => (

                <tr key={r.id}>

                  {["SUPER_ADMIN","ADMIN"].includes(rolActual) && (
                    <td style={styles.td}>
                      <input
                        type="checkbox"
                        checked={recargasSeleccionadasBorrar.includes(String(r.id))}
                        onChange={(e) =>
                          setRecargasSeleccionadasBorrar((actual) => {
                            const clave = String(r.id);
                            const set = new Set((actual || []).map(String));
                            if (e.target.checked) set.add(clave);
                            else set.delete(clave);
                            return Array.from(set);
                          })
                        }
                        aria-label={`Seleccionar recarga ${r.id}`}
                      />
                    </td>
                  )}

                  <td style={{...styles.td,fontWeight:800}}>
                    #{r.id}
                  </td>

                  <td style={styles.td}>
                    {formatearFechaHora(r.fecha_base)}
                  </td>

                  <td style={styles.td}>
                    {r.persona_tipo || "Alumno"}
                  </td>

                  <td style={styles.td}>
                    {r.alumno_nombre}
                  </td>

                  <td style={styles.td}>
                    {formatearMoneda(r.dinero_entregado)}
                  </td>

                  <td style={styles.td}>
                    {formatearMoneda(r.dinero_recargado)}
                  </td>

                  <td style={styles.td}>
                    {r.operador_nombre}
                  </td>

                  <td style={styles.td}>
                    {r.tipo_visual}
                  </td>

                  <td style={styles.td}>
                    {r.estado_visual}
                  </td>

                  <td style={styles.td}>
                    {r.documento_visual}
                  </td>

                  <td style={styles.td}>
                    {r.banco || "-"}
                  </td>

                  <td style={styles.td}>
                    {r.observacion || "-"}
                  </td>

                </tr>

              ))}

            </tbody>

          </table>

        </div>

      )}

    </div>
  </>
)}

        {vista === "ventas" && (
          <>
            <div style={styles.pageHeader}>
              <div>
                <h1 style={styles.dashboardTitle}>Ventas</h1>
                <p style={styles.dashboardSubtitle}>Consulta el historial de ventas</p>
              </div>

              <button
                style={styles.refreshButton}
                onClick={() => {
                  cargarVentas();
                  cargarProductos();
                  cargarAlumnos();
                }}
              >
                Refrescar
              </button>
            </div>

            <div style={styles.ventasTabs}>
  <button
    type="button"
    style={
      vistaVentasInterna === "registrar"
        ? styles.ventasTabActive
        : styles.ventasTab
    }
    onClick={abrirNuevaOrdenConsumidorFinal}
  >
    Nueva Orden
  </button>

  {["ADMIN","SUPER_ADMIN"].includes(rolActual) && (
    <button
      type="button"
      style={
        vistaVentasInterna === "consultar"
          ? styles.ventasTabActive
          : styles.ventasTab
      }
      onClick={async () => {
        setVistaVentasInterna("consultar");
        await Promise.all([
          cargarVentas(),
          cargarOperadoresVentas(),
        ]);
      }}
    >
      Consultar ventas
    </button>
  )}

  {vistaVentasInterna === "registrar" && (
    <input
      type="text"
      value={busquedaProductoNuevaOrden}
      onChange={(e) => setBusquedaProductoNuevaOrden(e.target.value)}
      placeholder="Buscar producto..."
      style={{
        ...styles.input,
        width: 260,
        maxWidth: "100%",
        marginLeft: 8,
        background: "#ffffff",
      }}
    />
  )}
</div>

          {vistaVentasInterna === "registrar" && (
  <div
    style={{
      background: "#ffffff",
      borderRadius: 18,
      overflow: "hidden",
      boxShadow: "0 10px 30px rgba(15, 23, 42, 0.10)",
      border: "1px solid #e5e7eb",
    }}
  >
    {/* CABECERA AZUL */}
    <div
      style={{
        background: "#2528b8",
        color: "#ffffff",
        padding: "18px 22px",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        gap: 16,
        flexWrap: "wrap",
      }}
    >
      <div>
        <h2 style={{ margin: 0, fontSize: 28, fontWeight: 800 }}>
          Nueva Orden
        </h2>

        <div style={{ marginTop: 8, fontSize: 14, opacity: 0.95 }}>
          {alumnoVentaSeleccionado ? (
            <>
              Compra para{" "}
              <strong>{obtenerNombreAlumno(alumnoVentaSeleccionado)}</strong>
            </>
          ) : (
            <>Selecciona un alumno o continúa como consumidor final</>
          )}
        </div>
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "stretch",
          gap: 10,
          flexWrap: "wrap",
        }}
      >
        {alumnoDetalle &&
          Number(ventaForm.alumno_id) === Number(alumnoDetalle.id) && (
            <button
              type="button"
              onClick={() => {
                const confirmar =
                  (Array.isArray(ventaItems) ? ventaItems : []).length === 0 ||
                  window.confirm(
                    "¿Deseas regresar a la ficha del alumno? Los productos agregados se eliminarán."
                  );

                if (!confirmar) return;

                limpiarFormularioVenta();
                setVistaAlumnoDetalle("datos");
                setVista("alumnos");
              }}
              style={{
                border: "1px solid rgba(255,255,255,0.7)",
                background: "#ffffff",
                color: "#2528b8",
                borderRadius: 10,
                padding: "11px 16px",
                fontWeight: 800,
                cursor: "pointer",
              }}
            >
              ← Regresar al alumno
            </button>
          )}

        <div
          style={{
            minWidth: 145,
            padding: "10px 14px",
            borderRadius: 10,
            background: "#dbe7ff",
            color: "#111827",
            textAlign: "center",
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 700 }}>Usuario</div>
          <div style={{ fontSize: 14, fontWeight: 800 }}>
            {alumnoVentaSeleccionado
              ? obtenerNombreAlumno(alumnoVentaSeleccionado)
              : profesorVentaSeleccionado
              ? `${profesorVentaSeleccionado.nombres || ""} ${
                  profesorVentaSeleccionado.apellidos || ""
                }`.trim()
              : "Consumidor final"}
          </div>
        </div>

        <div
          style={{
            minWidth: 125,
            padding: "10px 14px",
            borderRadius: 10,
            background: "#ffe0a3",
            color: "#111827",
            textAlign: "center",
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 700 }}>Total</div>
          <div style={{ fontSize: 24, fontWeight: 900 }}>
            {formatearMoneda(totalVentaCalculado)}
          </div>
        </div>

      </div>
    </div>

    {/* SELECCIÓN DE USUARIO */}
    {modoNuevaOrden === "identificar" && (
      <div
        style={{
          padding: 18,
          borderBottom: "1px solid #e5e7eb",
          background: "#f8fafc",
        }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: esPantallaCompacta
              ? "minmax(0, 1fr)"
              : "minmax(180px, 240px) minmax(240px, 1fr)",
            gap: 14,
          }}
        >
          <div>
            <label style={styles.label}>Tipo de usuario</label>
            <select
              value={tipoUsuarioNuevaOrden}
              onChange={(e) => setTipoUsuarioNuevaOrden(e.target.value)}
              style={styles.input}
            >
              <option value="TODOS">Todos</option>
              <option value="ESTUDIANTE">Estudiante</option>
              <option value="PADRE">Padre</option>
              <option value="PROFESOR">Profesor</option>
            </select>
          </div>

          <div>
            <label style={styles.label}>Buscar usuario o código</label>
            <input
              type="text"
              value={busquedaUsuarioNuevaOrden}
              onChange={(e) => setBusquedaUsuarioNuevaOrden(e.target.value)}
              style={styles.input}
              placeholder="Escribe nombre, cédula o código"
            />
          </div>
        </div>

        <div
          style={{
            marginTop: 14,
            display: "grid",
            gridTemplateColumns: esPantallaCompacta
              ? "repeat(2, minmax(0, 1fr))"
              : "repeat(auto-fill, minmax(220px, 1fr))",
            gap: 10,
          }}
        >
          {(tipoUsuarioNuevaOrden === "TODOS" ||
            tipoUsuarioNuevaOrden === "ESTUDIANTE") &&
            alumnosActivos
            .filter((a) => {
              const texto = busquedaUsuarioNuevaOrden.trim().toLowerCase();
              const nombre = obtenerNombreAlumno(a).toLowerCase();
              const codigo = String(
                a.codigo || obtenerCedulaAlumno(a) || ""
              ).toLowerCase();

              return !texto || nombre.includes(texto) || codigo.includes(texto);
            })
            .slice(0, 12)
            .map((a) => (
              <button
                type="button"
                key={a.id}
                onClick={() => {
                  setVentaForm((prev) => ({
                    ...prev,
                    alumno_id: String(a.id),
                    metodo_pago:
                      prev.metodo_pago === "RECARGA"
                        ? "RECARGA"
                        : prev.metodo_pago === "CREDITO"
                        ? "CREDITO"
                        : prev.metodo_pago,
                  }));
                  setModoNuevaOrden("consumidor_final");
                  setBusquedaUsuarioNuevaOrden("");
                }}
                style={{
                  border: "1px solid #cbd5e1",
                  background: "#ffffff",
                  borderRadius: 10,
                  padding: 12,
                  textAlign: "left",
                  cursor: "pointer",
                }}
              >
                <div style={{ fontWeight: 800, color: "#111827" }}>
                  {obtenerNombreAlumno(a)}
                </div>
                <div style={{ fontSize: 13, color: "#64748b", marginTop: 4 }}>
                  {obtenerCedulaAlumno(a) || "Sin cédula"} · Saldo{" "}
                  {formatearMoneda(a.saldo)}
                </div>
              </button>
            ))}

          {(tipoUsuarioNuevaOrden === "TODOS" ||
            tipoUsuarioNuevaOrden === "PROFESOR") &&
            profesores
              .filter((p) => {
                if (p.activo === false) return false;
                const texto =
                  busquedaUsuarioNuevaOrden.trim().toLowerCase();
                const nombre = `${p.nombres || ""} ${
                  p.apellidos || ""
                }`.toLowerCase();
                const codigo = String(
                  p.codigo || p.cedula || ""
                ).toLowerCase();

                return (
                  !texto ||
                  nombre.includes(texto) ||
                  codigo.includes(texto)
                );
              })
              .slice(0, 12)
              .map((p) => (
                <button
                  type="button"
                  key={`profesor-${p.id}`}
                  onClick={() => {
                    setVentaForm((prev) => ({
                      ...prev,
                      alumno_id: "",
                      profesor_id: String(p.id),
                      metodo_pago: "CREDITO_PROFESOR",
                    }));
                    setModoNuevaOrden("consumidor_final");
                    setBusquedaUsuarioNuevaOrden("");
                  }}
                  style={{
                    border: "1px solid #cbd5e1",
                    background: "#ffffff",
                    borderRadius: 10,
                    padding: 12,
                    textAlign: "left",
                    cursor: "pointer",
                  }}
                >
                  <div style={{ fontWeight: 800, color: "#111827" }}>
                    {`${p.nombres || ""} ${p.apellidos || ""}`.trim()}
                  </div>
                  <div
                    style={{
                      fontSize: 13,
                      color: "#64748b",
                      marginTop: 4,
                    }}
                  >
                    Profesor · {p.cedula || p.codigo || "Sin código"} ·
                    Saldo a favor {formatearMoneda(p.saldo || 0)} · CxP {formatearMoneda(p.cuentas_por_pagar ?? p.credito_utilizado ?? 0)}
                  </div>
                </button>
              ))}
        </div>
      </div>
    )}

    {/* CONTENIDO PRINCIPAL */}
    <form ref={formNuevaOrdenRef} onSubmit={crearVenta}>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(0, 1fr)",
          minHeight: 650,
        }}
      >
        {/* ÁREA DE PRODUCTOS */}
        <section
          style={{
            padding: esPantallaCompacta ? 8 : 20,
            minWidth: 0,
          }}
        >
          <div
            style={{
              textAlign: "center",
              fontSize: 18,
              marginBottom: 16,
              color: "#111827",
            }}
          >
            Configura la compra y selecciona los productos
          </div>

          <div
            ref={cabeceraNuevaOrdenRef}
            style={{
              border: "2px solid #2637d9",
              borderRadius: 10,
              padding: 14,
              display: "grid",
              gridTemplateColumns: esPantallaCompacta ? "1fr" : "1fr 1fr",
              gap: esPantallaCompacta ? 8 : 16,
              maxWidth: 1100,
              margin: "0 auto 22px auto",
              background: "#eef4ff",
            }}
          >
            <div>
              <label style={styles.label}>Local</label>
              <input value={normalizarUbicacionFrontend(localNuevaOrden||"PRINCIPAL",obtenerInstitucionActivaId())} style={styles.input} readOnly />
            </div>

            <div>
              <label style={styles.label}>Fecha de la orden</label>
              <input
                type="date"
                value={fechaNuevaOrden}
                onChange={(e) => setFechaNuevaOrden(e.target.value)}
                style={{ ...styles.input, background: "#ffffff" }}
              />
            </div>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: esPantallaCompacta
                ? "minmax(0, 1fr)"
                : "minmax(0, 1fr) minmax(330px, 390px)",
              gap: esPantallaCompacta ? 12 : 18,
              alignItems: "start",
              position: "relative",
            }}
          >
            <div style={{ minWidth: 0 }}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: esPantallaCompacta
                ? "repeat(2, minmax(0, 1fr))"
                : "repeat(5, minmax(0, 1fr))",
              gap: esPantallaCompacta ? 6 : 8,
            }}
          >
            {productosActivos
              .filter((p) => {
                const texto = busquedaProductoNuevaOrden
                  .trim()
                  .toLowerCase();

                const coincideTexto =
                  !texto ||
                  String(p.nombre || "")
                    .toLowerCase()
                    .includes(texto) ||
                  String(p.codigo || "")
                    .toLowerCase()
                    .includes(texto);

                const coincideCategoria =
                  categoriaNuevaOrden === "TODOS" ||
                  String(p.categoria || "") === categoriaNuevaOrden;

                const precioValido =
                  Number.isFinite(Number(p.precio)) &&
                  Number(p.precio) > 0;

                const stockDisponible = stockDisponibleVentaProducto(
                  p,
                  localNuevaOrden
                );

                const tieneStock = stockDisponible >= 1;

                // Nueva Orden muestra únicamente productos vendibles:
                // precio mayor a cero y stock desde 1 en adelante.
                return (
                  coincideTexto &&
                  coincideCategoria &&
                  precioValido &&
                  tieneStock
                );
              })
              .map((producto) => {
                const itemExistente = (
                  Array.isArray(ventaItems) ? ventaItems : []
                ).find(
                  (item) =>
                    String(item.producto_id) === String(producto.id)
                );

                const sinStock =
                  stockDisponibleVentaProducto(
                    producto,
                    localNuevaOrden
                  ) <= 0;

                return (
                  <article
                    key={producto.id}
                    role="button"
                    tabIndex={sinStock ? -1 : 0}
                    onClick={(e) => {
                      if (
                        sinStock ||
                        itemExistente ||
                        ventaRapidaBloqueadaRef.current ||
                        ventaEnvioEnCursoRef.current ||
                        Date.now() < Number(ventaRapidaCooldownHastaRef.current || 0) ||
                        Number(e?.detail || 0) > 1
                      ) return;

                      const tag = String(
                        e?.target?.tagName || ""
                      ).toUpperCase();

                      if (
                        ["INPUT", "BUTTON", "SELECT", "TEXTAREA", "LABEL"].includes(
                          tag
                        )
                      ) {
                        return;
                      }

                      setVentaItems((prev) => [
                        ...(Array.isArray(prev) ? prev : []),
                        {
                          producto_id: String(producto.id),
                          cantidad: "1",
                        },
                      ]);
                    }}
                    onDoubleClick={(e) => {
                      const ahoraClick = Date.now();

                      if (
                        sinStock ||
                        ventaRapidaBloqueadaRef.current ||
                        ventaEnvioEnCursoRef.current ||
                        ahoraClick < Number(ventaRapidaCooldownHastaRef.current || 0)
                      ) {
                        return;
                      }

                      // Un mismo gesto de doble/triple clic no puede generar
                      // más de una venta automática.
                      ventaRapidaCooldownHastaRef.current = ahoraClick + 2000;

                      const tag = String(e?.target?.tagName || "").toUpperCase();
                      if (["INPUT", "BUTTON", "SELECT", "TEXTAREA", "LABEL"].includes(tag)) {
                        return;
                      }

                      e.preventDefault();
                      e.stopPropagation();
                      ventaRapidaBloqueadaRef.current = true;

                      // DOBLE CLIC DE CAJA:
                      // garantizamos que el producto esté en la orden antes de enviarla.
                      setVentaItems((prev) => {
                        const lista = Array.isArray(prev) ? prev : [];
                        const existe = lista.some(
                          (item) => String(item.producto_id) === String(producto.id)
                        );

                        if (existe) return lista;

                        return [
                          ...lista,
                          {
                            producto_id: String(producto.id),
                            cantidad: "1",
                          },
                        ];
                      });

                      // Esperamos a que React pinte el producto/cantidad y luego
                      // usamos exactamente el mismo flujo seguro de "Crear orden".
                      window.setTimeout(() => {
                        if (formNuevaOrdenRef.current) {
                          formNuevaOrdenRef.current.requestSubmit();
                        } else {
                          window.setTimeout(() => {
                            ventaEnvioEnCursoRef.current = false;
                            ventaRapidaBloqueadaRef.current = false;
                          }, 1500);
                        }
                      }, 250);
                    }}
                    title="1 clic: agregar producto · Doble clic: cobrar e imprimir"
                    onKeyDown={(e) => {
                      if (
                        sinStock ||
                        itemExistente ||
                        !["Enter", " "].includes(e.key)
                      ) {
                        return;
                      }

                      e.preventDefault();

                      setVentaItems((prev) => [
                        ...(Array.isArray(prev) ? prev : []),
                        {
                          producto_id: String(producto.id),
                          cantidad: "1",
                        },
                      ]);
                    }}
                    style={{
                      border: itemExistente
                        ? "2px solid #2536db"
                        : "1px solid #e5e7eb",
                      borderRadius: 14,
                      background: "#ffffff",
                      padding: 10,
                      boxShadow: "0 8px 18px rgba(15,23,42,0.08)",
                      cursor: sinStock
                        ? "not-allowed"
                        : itemExistente
                        ? "default"
                        : "pointer",
                      userSelect: "none",
                      WebkitTapHighlightColor: "transparent",
                      touchAction: "manipulation",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: 7,
                        alignItems: "stretch",
                      }}
                    >
                      {producto.imagen && (
                        <div
                          style={{
                            width: "100%",
                            height: 78,
                            borderRadius: 9,
                            overflow: "hidden",
                            background: "#eef2ff",
                          }}
                        >
                          <img
                            src={producto.imagen}
                            alt={producto.nombre || "Producto"}
                            style={{
                              width: "100%",
                              height: "100%",
                              objectFit: "cover",
                              display: "block",
                            }}
                          />
                        </div>
                      )}

                      <div style={{minWidth:0,maxWidth:"100%"}}>
                        <div
                          style={{
                            fontSize: 12,
                            lineHeight: 1.15,
                            fontWeight: 900,
                            color: "#111827",
                            textTransform: "uppercase",
                            minWidth: 0,
                            maxWidth: "100%",
                            overflowWrap: "anywhere",
                            wordBreak: "break-word",
                            hyphens: "auto",
                          }}
                        >
                          {producto.nombre}
                        </div>

                        <div
                          style={{
                            marginTop: 5,
                            fontSize: 11,
                            lineHeight: 1.2,
                            fontWeight: 700,
                          }}
                        >
                          Costo: {formatearMoneda(producto.precio)}
                        </div>

                        <div
                          style={{
                            display: "inline-block",
                            marginTop: 8,
                            padding: "4px 12px",
                            borderRadius: 999,
                            background: sinStock ? "#fee2e2" : "#dcfce7",
                            color: sinStock ? "#b91c1c" : "#166534",
                            fontSize: 10,
                            lineHeight: 1.15,
                            fontWeight: 800,
                            maxWidth: "100%",
                            whiteSpace: "normal",
                            overflowWrap: "anywhere",
                          }}
                        >
                          Stock {localNuevaOrden}: {stockDisponibleVentaProducto(producto, localNuevaOrden)}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={sinStock}
                      onClick={() => {
                        if (itemExistente) {
                          const indice = ventaItems.findIndex(
                            (item) =>
                              String(item.producto_id) ===
                              String(producto.id)
                          );

                          if (indice >= 0) {
                            eliminarItemVenta(indice);
                          }

                          return;
                        }

                        setVentaItems((prev) => [
                          ...(Array.isArray(prev) ? prev : []),
                          {
                            producto_id: String(producto.id),
                            cantidad: "1",
                          },
                        ]);
                      }}
                      style={{
                        width: "100%",
                        marginTop: 8,
                        border: "none",
                        borderRadius: 8,
                        padding: "9px 8px",
                        background: sinStock
                          ? "#cbd5e1"
                          : itemExistente
                          ? "#fee2e2"
                          : "#bcd0ff",
                        color: sinStock
                          ? "#64748b"
                          : itemExistente
                          ? "#b91c1c"
                          : "#1726a4",
                        fontWeight: 900,
                        fontSize: 12,
                        lineHeight: 1.15,
                        whiteSpace: "normal",
                        overflowWrap: "anywhere",
                        cursor: sinStock ? "not-allowed" : "pointer",
                      }}
                    >
                      {sinStock
                        ? "Sin stock"
                        : itemExistente
                        ? "Quitar producto"
                        : "Agregar producto"}
                    </button>

                    {itemExistente && (
                      <div
                        style={{
                          marginTop: 10,
                          display: "flex",
                          flexDirection: "column",
                          gap: 6,
                          alignItems: "stretch",
                          width: "100%",
                        }}
                      >
                        <label
                          style={{
                            fontSize: 13,
                            fontWeight: 800,
                            color: "#334155",
                            textAlign: "center",
                            display: "block",
                          }}
                        >
                          Cantidad
                        </label>

                        <input
                          type="number"
                          min="1"
                          onClick={(e) => e.stopPropagation()}
                          onTouchStart={(e) => e.stopPropagation()}
                          max={Math.max(
                            1,
                            Number(
                              stockDisponibleVentaProducto(
                                producto,
                                localNuevaOrden
                              ) || 0
                            )
                          )}
                          step="1"
                          value={String(itemExistente.cantidad ?? "")}
                          onChange={(e) => {
                            const indice = ventaItems.findIndex(
                              (item) =>
                                String(item.producto_id) ===
                                String(producto.id)
                            );

                            if (indice < 0) return;

                            const disponible = Number(
                              stockDisponibleVentaProducto(
                                producto,
                                localNuevaOrden
                              ) || 0
                            );

                            const texto = String(e.target.value || "")
                              .replace(/[^0-9]/g, "")
                              .slice(0, 4);

                            if (!texto) {
                              actualizarItemVenta(
                                indice,
                                "cantidad",
                                ""
                              );
                              return;
                            }

                            const cantidad = Number(texto);

                            if (cantidad <= 0) {
                              actualizarItemVenta(
                                indice,
                                "cantidad",
                                ""
                              );
                              return;
                            }

                            if (cantidad > disponible) {
                              alert(
                                `No puedes superar el stock disponible: ${disponible}`
                              );

                              actualizarItemVenta(
                                indice,
                                "cantidad",
                                String(disponible)
                              );
                              return;
                            }

                            actualizarItemVenta(
                              indice,
                              "cantidad",
                              String(cantidad)
                            );
                          }}
                          onBlur={(e) => {
                            const indice = ventaItems.findIndex(
                              (item) =>
                                String(item.producto_id) ===
                                String(producto.id)
                            );

                            if (indice < 0) return;

                            const cantidad = Number(e.target.value || 0);

                            if (!Number.isInteger(cantidad) || cantidad <= 0) {
                              actualizarItemVenta(
                                indice,
                                "cantidad",
                                ""
                              );
                            }
                          }}
                          style={{
                            width: "100%",
                            minWidth: 0,
                            height: 44,
                            boxSizing: "border-box",
                            border: "2px solid #64748b",
                            borderRadius: 8,
                            padding: "8px 10px",
                            fontSize: 18,
                            fontWeight: 900,
                            textAlign: "center",
                            background: "#ffffff",
                          }}
                          placeholder="0"
                        />
                      </div>
                    )}
                  </article>
                );
              })}
          </div>


            </div>

            <aside
              style={{
                minWidth: esPantallaCompacta ? 0 : 330,
                width: "100%",
                alignSelf: "stretch",
                position: "relative",
              }}
            >
          {/* RESUMEN DE LA ORDEN */}
          <div
            style={{
              // PANEL FLOTANTE CON LÍMITE:
              // permanece visible mientras se recorren los productos.
              // Su posición sigue el borde inferior del bloque azul;
              // al llegar a 176px queda fijado y no sube más.
              position: esPantallaCompacta ? "relative" : "fixed",
              top: esPantallaCompacta ? "auto" : topPanelPagoNuevaOrden,
              right: esPantallaCompacta ? "auto" : 24,
              zIndex: 80,
              width: esPantallaCompacta
                ? "100%"
                : "min(390px, calc(100vw - 330px))",
              maxWidth: esPantallaCompacta ? "none" : 390,
              maxHeight: esPantallaCompacta
                ? "none"
                : `calc(100vh - ${topPanelPagoNuevaOrden + 14}px)`,
              overflowY: esPantallaCompacta ? "visible" : "auto",
              boxSizing: "border-box",
              pointerEvents: "auto",
            }}
          >
            <div
              style={{
                border: "1px solid #dbe3f0",
                borderRadius: 12,
                padding: 16,
                background: "#f8fafc",
              }}
            >
              {ventaItemsCalculados.some(
                (item) => item?.producto && Number(item?.cantidad || 0) > 0
              ) && (
                <div
                  style={{
                    marginBottom: 14,
                    padding: "10px 12px",
                    border: "1px solid #cbd5e1",
                    borderRadius: 10,
                    background: "#ffffff",
                  }}
                >
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 800,
                      color: "#475569",
                      marginBottom: 6,
                    }}
                  >
                    Productos seleccionados
                  </div>

                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: 6,
                      maxHeight: 96,
                      overflowY: "auto",
                      paddingRight: 2,
                    }}
                  >
                    {ventaItemsCalculados
                      .filter(
                        (item) =>
                          item?.producto && Number(item?.cantidad || 0) > 0
                      )
                      .map((item, indice) => (
                        <div
                          key={`${item.producto_id}-${indice}`}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 6,
                            padding: "6px 9px",
                            borderRadius: 999,
                            background: "#f1f5f9",
                            border: "1px solid #e2e8f0",
                            fontSize: 12,
                            fontWeight: 800,
                            color: "#0f172a",
                            lineHeight: 1.2,
                          }}
                          title={String(item.producto?.nombre || "")}
                        >
                          <span
                            style={{
                              maxWidth: 230,
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {item.producto?.nombre || "Producto"}
                          </span>
                          <span style={{ color: "#2563eb" }}>
                            x{Number(item.cantidad || 0)}
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              <label style={styles.label}>Método de pago</label>
              <select
                value={ventaForm.metodo_pago}
                onChange={(e) => {
                  const nuevoMetodo = e.target.value;

                  // Efectivo y transferencia funcionan inmediatamente.
                  if (
                    nuevoMetodo === "EFECTIVO" ||
                    nuevoMetodo === "TRANSFERENCIA"
                  ) {
                    setVentaForm((prev) => ({
                      ...prev,
                      metodo_pago: nuevoMetodo,
                    }));
                    return;
                  }

                  // Saldo y crédito del alumno:
                  // si todavía no hay alumno identificado, abrimos
                  // automáticamente el buscador de estudiantes.
                  if (
                    nuevoMetodo === "RECARGA" ||
                    nuevoMetodo === "CREDITO"
                  ) {
                    setVentaForm((prev) => ({
                      ...prev,
                      profesor_id: "",
                      metodo_pago: nuevoMetodo,
                    }));

                    if (!alumnoVentaSeleccionado) {
                      setModoNuevaOrden("identificar");
                      setTipoUsuarioNuevaOrden("ESTUDIANTE");
                      setBusquedaUsuarioNuevaOrden("");
                      return;
                    }

                    if (nuevoMetodo === "RECARGA") {
                      const saldoDisponible = Number(
                        alumnoVentaSeleccionado.saldo || 0
                      );
                      const totalActual = Number(totalVentaCalculado || 0);

                      if (saldoDisponible <= 0) {
                        alert(
                          "SALDO INSUFICIENTE. Este estudiante tiene $0.00 disponible. La venta con saldo queda bloqueada."
                        );
                      } else if (
                        totalActual > 0 &&
                        totalActual > saldoDisponible
                      ) {
                        alert(
                          `SALDO INSUFICIENTE.\nDisponible: ${formatearMoneda(
                            saldoDisponible
                          )}\nTotal de la orden: ${formatearMoneda(totalActual)}`
                        );
                      }
                    }
                    return;
                  }

                  // Crédito profesor:
                  // si todavía no hay profesor, abrimos directamente
                  // la identificación filtrada por profesores.
                  if (nuevoMetodo === "CREDITO_PROFESOR") {
                    if (
                      false &&
                      Number(profesorVentaSeleccionado?.saldo || 0) > 0.0001
                    ) {
                      alert(
                        `El crédito del profesor se habilita únicamente cuando su saldo a favor llegue a $0.00.\nSaldo actual: ${formatearMoneda(
                          profesorVentaSeleccionado.saldo || 0
                        )}`
                      );

                      setVentaForm((prev) => ({
                        ...prev,
                        alumno_id: "",
                        metodo_pago: "EFECTIVO",
                      }));
                      return;
                    }

                    setVentaForm((prev) => ({
                      ...prev,
                      alumno_id: "",
                      metodo_pago: nuevoMetodo,
                    }));

                    if (!profesorVentaSeleccionado) {
                      setModoNuevaOrden("identificar");
                      setTipoUsuarioNuevaOrden("PROFESOR");
                      setBusquedaUsuarioNuevaOrden("");
                    }
                  }
                }}
                style={styles.input}
              >
                {/*
                  REGLAS DE PAGO:
                  - Consumidor final: Efectivo / Transferencia.
                  - Consumidor final: Efectivo / Transferencia.
                  - Alumno seleccionado: conserva Saldo / Crédito del alumno.
                  - Profesor seleccionado: solo Crédito.
                  - Si Registrar compras por pagar está en NO, Crédito queda bloqueado.
                */}
                {!alumnoVentaSeleccionado && !profesorVentaSeleccionado && (
                  <>
                    <option value="EFECTIVO">Efectivo</option>
                    <option value="TRANSFERENCIA">Transferencia</option>
                  </>
                )}

                {modoNuevaOrden !== "consumidor_final" &&
                  alumnoVentaSeleccionado &&
                  !profesorVentaSeleccionado && (
                    <>
                      <option value="RECARGA">Saldo del alumno</option>
                      <option value="CREDITO">Crédito del alumno</option>
                    </>
                  )}

                {profesorVentaSeleccionado && (
                  <option
                    value="CREDITO_PROFESOR"
                    disabled={
                      !(
                        profesorVentaSeleccionado.registrar_compras_por_pagar === true ||
                        profesorVentaSeleccionado.compras_por_pagar_habilitadas === true
                      )
                    }
                  >
                    {profesorVentaSeleccionado.registrar_compras_por_pagar === true ||
                    profesorVentaSeleccionado.compras_por_pagar_habilitadas === true
                      ? "Crédito"
                      : "Crédito (NO habilitado)"}
                  </option>
                )}
              </select>

              {profesorVentaSeleccionado &&
                Number(profesorVentaSeleccionado.saldo || 0) > 0.0001 && (
                  <div
                    style={{
                      marginTop: 10,
                      borderRadius: 8,
                      background: "#fff7ed",
                      border: "1px solid #fdba74",
                      color: "#9a3412",
                      padding: 10,
                      fontWeight: 800,
                      lineHeight: 1.4,
                    }}
                  >
                    Saldo a favor del profesor disponible.
                    Saldo actual:{" "}
                    {formatearMoneda(profesorVentaSeleccionado.saldo || 0)}
                  </div>
                )}

              <div style={{ height: 12 }} />

              <label style={styles.label}>Observación</label>
              <input
                type="text"
                value={ventaForm.observacion}
                onChange={(e) =>
                  setVentaForm((prev) => ({
                    ...prev,
                    observacion: e.target.value,
                  }))
                }
                placeholder="Observación"
                style={styles.input}
              />

              {alumnoVentaSeleccionado &&
                String(alumnoVentaSeleccionado.observacion_padre || "").trim() && (
                  <div
                    role="alert"
                    style={{
                      marginTop: 12,
                      border: "2px solid #dc2626",
                      borderRadius: 10,
                      background: "#fef2f2",
                      color: "#991b1b",
                      padding: 12,
                      fontWeight: 800,
                      lineHeight: 1.45,
                    }}
                  >
                    <div style={{ fontSize: 13, marginBottom: 4 }}>
                      ADVERTENCIA DEL REPRESENTANTE
                    </div>
                    <div style={{ fontSize: 16 }}>
                      {String(alumnoVentaSeleccionado.observacion_padre).trim()}
                    </div>
                    <div
                      style={{
                        marginTop: 6,
                        fontSize: 12,
                        fontWeight: 600,
                        color: "#7f1d1d",
                      }}
                    >
                      Información preventiva. Esta advertencia NO bloquea la venta automáticamente.
                    </div>
                  </div>
                )}

              {ventaForm.metodo_pago === "RECARGA" &&
                alumnoVentaSeleccionado && (
                  <>
                    <div
                      style={{
                        marginTop: 12,
                        borderRadius: 8,
                        background:
                          Number(alumnoVentaSeleccionado.saldo || 0) <= 0 ||
                          Number(totalVentaCalculado || 0) >
                            Number(alumnoVentaSeleccionado.saldo || 0)
                            ? "#fef2f2"
                            : "#dcfce7",
                        border:
                          Number(alumnoVentaSeleccionado.saldo || 0) <= 0 ||
                          Number(totalVentaCalculado || 0) >
                            Number(alumnoVentaSeleccionado.saldo || 0)
                            ? "2px solid #dc2626"
                            : "1px solid #86efac",
                        color:
                          Number(alumnoVentaSeleccionado.saldo || 0) <= 0 ||
                          Number(totalVentaCalculado || 0) >
                            Number(alumnoVentaSeleccionado.saldo || 0)
                            ? "#991b1b"
                            : "#166534",
                        padding: 10,
                        fontWeight: 800,
                      }}
                    >
                      Saldo disponible:{" "}
                      {formatearMoneda(
                        alumnoVentaSeleccionado.saldo || 0
                      )}
                    </div>

                    {(Number(alumnoVentaSeleccionado.saldo || 0) <= 0 ||
                      Number(totalVentaCalculado || 0) >
                        Number(alumnoVentaSeleccionado.saldo || 0)) && (
                      <div
                        role="alert"
                        style={{
                          marginTop: 8,
                          borderRadius: 8,
                          background: "#dc2626",
                          color: "#ffffff",
                          padding: 10,
                          fontWeight: 900,
                          lineHeight: 1.35,
                        }}
                      >
                        VENTA BLOQUEADA POR SALDO INSUFICIENTE
                      </div>
                    )}
                  </>
                )}

              {ventaForm.metodo_pago === "CREDITO" &&
                alumnoVentaSeleccionado && (
                  <div
                    style={{
                      marginTop: 12,
                      borderRadius: 8,
                      background: "#fff7ed",
                      color: "#9a3412",
                      padding: 10,
                      fontWeight: 800,
                    }}
                  >
                    Compras por pagar:{" "}
                    {formatearMoneda(
                      Math.max(
                        0,
                        Number(
                          alumnoVentaSeleccionado.limite_credito ||
                            0
                        ) -
                          Number(
                            alumnoVentaSeleccionado.credito_utilizado ||
                              0
                          )
                      )
                    )}
                  </div>
                )}

              {ventaForm.metodo_pago === "CREDITO_PROFESOR" &&
                profesorVentaSeleccionado && (
                  <div
                    style={{
                      marginTop: 12,
                      borderRadius: 8,
                      background: "#eef2ff",
                      color: "#2435bd",
                      padding: 10,
                      fontWeight: 800,
                    }}
                  >
                    Cuentas por pagar actuales:{" "}
                    {formatearMoneda(
                      profesorVentaSeleccionado.cuentas_por_pagar ??
                      profesorVentaSeleccionado.credito_utilizado ??
                      0
                    )}
                  </div>
                )}


              <div
                style={{
                  marginTop: 16,
                  borderRadius: 10,
                  background: "#2528b8",
                  color: "#ffffff",
                  padding: 16,
                  textAlign: "center",
                }}
              >
                <div style={{ fontSize: 13 }}>Total de la orden</div>
                <div style={{ fontSize: 30, fontWeight: 900 }}>
                  {formatearMoneda(totalVentaCalculado)}
                </div>
              </div>

              {/* RECIBIDO / VUELTO / SALDO - debajo del total */}
              <div
                style={{
                  marginTop: 12,
                  display: "grid",
                  gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                  gap: 10,
                  alignItems: "stretch",
                }}
              >
                <div
                  style={{
                    minWidth: 0,
                    padding: "10px 8px",
                    borderRadius: 10,
                    background: "#ffffff",
                    border: "1px solid #cbd5e1",
                    color: "#111827",
                    textAlign: "center",
                  }}
                >
                  <div style={{ fontSize: 12, fontWeight: 800 }}>Recibido</div>
                  {ventaForm.metodo_pago === "EFECTIVO" ? (
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={efectivoRecibidoNuevaOrden}
                      onChange={(e) => setEfectivoRecibidoNuevaOrden(e.target.value)}
                      placeholder="0.00"
                      style={{
                        width: "100%",
                        boxSizing: "border-box",
                        marginTop: 5,
                        border: "1px solid #94a3b8",
                        borderRadius: 7,
                        padding: "7px 5px",
                        fontSize: 18,
                        fontWeight: 900,
                        textAlign: "center",
                        background: "#ffffff",
                      }}
                    />
                  ) : (
                    <div style={{ marginTop: 7, fontSize: 20, fontWeight: 900 }}>
                      -
                    </div>
                  )}
                </div>

                <div
                  style={{
                    minWidth: 0,
                    padding: "10px 8px",
                    borderRadius: 10,
                    background: "#fef3c7",
                    border: "1px solid #fde68a",
                    color: "#111827",
                    textAlign: "center",
                  }}
                >
                  <div style={{ fontSize: 12, fontWeight: 800 }}>Vuelto</div>
                  <div style={{ marginTop: 7, fontSize: 20, fontWeight: 900 }}>
                    {ventaForm.metodo_pago === "EFECTIVO"
                      ? formatearMoneda(
                          Math.max(
                            0,
                            Number(efectivoRecibidoNuevaOrden || 0) -
                              Number(totalVentaCalculado || 0)
                          )
                        )
                      : "-"}
                  </div>
                </div>

                <div
                  style={{
                    minWidth: 0,
                    padding: "10px 8px",
                    borderRadius: 10,
                    background: "#d9f4df",
                    border: "1px solid #bbf7d0",
                    color: "#111827",
                    textAlign: "center",
                  }}
                >
                  <div style={{ fontSize: 12, fontWeight: 800 }}>Saldo</div>
                  <div style={{ marginTop: 7, fontSize: 20, fontWeight: 900 }}>
                    {formatearMoneda(
                      alumnoVentaSeleccionado?.saldo ||
                        profesorVentaSeleccionado?.saldo ||
                        0
                    )}
                  </div>
                </div>
              </div>
              <button
                type="submit"
                disabled={
                  ventaProcesando ||
                  (Array.isArray(ventaItemsCalculados)
                    ? ventaItemsCalculados
                    : []
                  ).length === 0 ||
                  (Array.isArray(ventaItemsCalculados)
                    ? ventaItemsCalculados
                    : []
                  ).some(
                    (item) =>
                      !Number.isFinite(Number(item.cantidad)) ||
                      Number(item.cantidad) <= 0
                  ) ||
                  (
                    ventaForm.metodo_pago === "RECARGA" &&
                    alumnoVentaSeleccionado &&
                    (
                      Number(alumnoVentaSeleccionado.saldo || 0) <= 0 ||
                      Number(totalVentaCalculado || 0) >
                        Number(alumnoVentaSeleccionado.saldo || 0)
                    )
                  )
                }
                style={{
                  width: "100%",
                  marginTop: 14,
                  border: "none",
                  borderRadius: 9,
                  padding: "13px 12px",
                  background:
                    ventaProcesando ||
                    (Array.isArray(ventaItemsCalculados)
                      ? ventaItemsCalculados
                      : []
                    ).length === 0 ||
                    (Array.isArray(ventaItemsCalculados)
                      ? ventaItemsCalculados
                      : []
                    ).some(
                      (item) =>
                        !Number.isFinite(Number(item.cantidad)) ||
                        Number(item.cantidad) <= 0
                    )
                      ? "#94a3b8"
                      : "#ff8748",
                  color: "#ffffff",
                  fontWeight: 900,
                  cursor:
                    ventaProcesando ||
                    (Array.isArray(ventaItemsCalculados)
                      ? ventaItemsCalculados
                      : []
                    ).length === 0 ||
                    (Array.isArray(ventaItemsCalculados)
                      ? ventaItemsCalculados
                      : []
                    ).some(
                      (item) =>
                        !Number.isFinite(Number(item.cantidad)) ||
                        Number(item.cantidad) <= 0
                    )
                      ? "not-allowed"
                      : "pointer",
                }}
              >
                {ventaProcesando ? "Procesando venta..." : "Crear orden"}
              </button>

              {mensajeVentaRapida ? (
                <div
                  style={{
                    marginTop: 9,
                    padding: "9px 10px",
                    borderRadius: 8,
                    textAlign: "center",
                    fontSize: 13,
                    fontWeight: 900,
                    background: mensajeVentaRapida.startsWith("✓")
                      ? "#dcfce7"
                      : "#fff7ed",
                    color: mensajeVentaRapida.startsWith("✓")
                      ? "#166534"
                      : "#9a3412",
                    border: `1px solid ${
                      mensajeVentaRapida.startsWith("✓")
                        ? "#86efac"
                        : "#fed7aa"
                    }`,
                  }}
                >
                  {mensajeVentaRapida}
                </div>
              ) : null}

              <button
                type="button"
                onClick={() => {
                  const confirmar =
                    (Array.isArray(ventaItems) ? ventaItems : []).length ===
                      0 ||
                    window.confirm(
                      "¿Deseas cancelar esta orden y eliminar los productos agregados?"
                    );
                  if (!confirmar) return;
                  limpiarFormularioVenta();
                }}
                style={{
                  width: "100%",
                  marginTop: 10,
                  border: "1px solid #dc2626",
                  borderRadius: 9,
                  padding: "12px 12px",
                  background: "#ffffff",
                  color: "#b91c1c",
                  fontWeight: 900,
                  cursor: "pointer",
                }}
              >
                Cancelar orden
              </button>
            </div>
          </div>



            </aside>
          </div>
        </section>
      </div>
    </form>
  </div>
)}
            {vistaVentasInterna === "consultar" &&
              ["ADMIN","SUPER_ADMIN"].includes(rolActual) && (
              <>
                <div style={styles.box}>
                  <div style={styles.filtersGridPaymon}>
                    <div style={styles.filterField}>
                      <label style={styles.filterLabelTop}>Tipo de fecha</label>
                      <select
                        value={ventasFiltros.tipo_fecha}
                        onChange={(e) =>
                          setVentasFiltros({
                            ...ventasFiltros,
                            tipo_fecha: e.target.value,
                          })
                        }
                        style={styles.input}
                      >
                        <option value="created_at">Compras</option>
                      </select>
                    </div>
                    <div style={styles.filterField}>
                      <label style={styles.filterLabelTop}>Fecha inicial</label>
                      <input
                        type="date"
                        value={ventasFiltros.fecha_inicio}
                        onChange={(e) =>
                          setVentasFiltros({
                            ...ventasFiltros,
                            fecha_inicio: e.target.value,
                          })
                        }
                        style={styles.input}
                      />
                    </div>
                    <div style={styles.filterField}>
                      <label style={styles.filterLabelTop}>Fecha final</label>
                      <input
                        type="date"
                        value={ventasFiltros.fecha_fin}
                        onChange={(e) =>
                          setVentasFiltros({
                            ...ventasFiltros,
                            fecha_fin: e.target.value,
                          })
                        }
                        style={styles.input}
                      />
                    </div>
                    <div style={styles.filterField}>
                      <label style={styles.filterLabelTop}>Tipo de orden</label>
                      <select
                        value={ventasFiltros.tipo_orden}
                        onChange={(e) =>
                          setVentasFiltros({
                            ...ventasFiltros,
                            tipo_orden: e.target.value,
                          })
                        }
                        style={styles.input}
                      >
                        <option value="">Selecciona</option>
                        <option value="NORMAL">Normal</option>
                      </select>
                    </div>
                    <div style={styles.filterField}>
                      <label style={styles.filterLabelTop}>Orden ID</label>
                      <input
                        type="text"
                        placeholder="Ej: 2043"
                        value={ventasFiltros.orden_id}
                        onChange={(e) =>
                          setVentasFiltros({
                            ...ventasFiltros,
                            orden_id: e.target.value,
                          })
                        }
                        style={styles.input}
                      />
                    </div>
                    <div style={styles.filterField}>
                      <label style={styles.filterLabelTop}>Ubicación</label>
                      <select
                        value={ventasFiltros.ubicacion}
                        onChange={(e) =>
                          setVentasFiltros({
                            ...ventasFiltros,
                            ubicacion: e.target.value,
                            operador: "",
                          })
                        }
                        style={styles.input}
                      >
                        <option value="">Selecciona</option>
                        {Number(institucionActivaId) === 1 ? (
                          <option value="BAR">BAR</option>
                        ) : Number(institucionActivaId) === 2 ? (
                          <>
                            <option value="BAR PRINCIPAL">BAR PRINCIPAL</option>
                            <option value="KIOSKO">KIOSKO</option>
                          </>
                        ) : (
                          <option value="PRINCIPAL">Principal</option>
                        )}
                      </select>
                    </div>
                    <div style={styles.filterField}>
                      <label style={styles.filterLabelTop}>Operador</label>
                      <select
                        value={ventasFiltros.operador}
                        onChange={(e) =>
                          setVentasFiltros({
                            ...ventasFiltros,
                            operador: e.target.value,
                          })
                        }
                        style={styles.input}
                      >
                        <option value="">Selecciona</option>
                        {operadoresVentasDisponibles.map((operador) => (
                          <option
                            key={operador.id || operador.nombre}
                            value={operador.id || operador.nombre}
                          >
                            {operador.nombre}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div style={styles.filterField}>
                      <label style={styles.filterLabelTop}>Estado</label>
                      <select
                        value={ventasFiltros.estado}
                        onChange={(e) =>
                          setVentasFiltros({
                            ...ventasFiltros,
                            estado: e.target.value,
                          })
                        }
                        style={styles.input}
                      >
                        <option value="ENTREGADA">Entregada</option>
                      </select>
                    </div>
                    <div style={styles.filterField}>
                      <label style={styles.filterLabelTop}>Forma de pago</label>
                      <select
                        value={ventasFiltros.metodo_pago}
                        onChange={(e) =>
                          setVentasFiltros({
                            ...ventasFiltros,
                            metodo_pago: e.target.value,
                          })
                        }
                        style={styles.input}
                      >
                        <option value="todos">Selecciona</option>
                        <option value="EFECTIVO">Efectivo</option>
                        <option value="TRANSFERENCIA">Transferencia</option>
                        <option value="RECARGA">Recarga</option>
                        <option value="SALDO">Saldo</option>
                        <option value="CREDITO">Crédito</option>
                        <option value="CREDITO_PROFESOR">Cuenta por pagar</option>
                      </select>
                    </div>
                  </div>
                  <div style={styles.filterButtons}>
                    <button
                      type="button"
                      style={styles.button}
                      onClick={() => setVentasFiltros({ ...ventasFiltros })}
                    >
                      Consultar
                    </button>
                    <button
                      type="button"
                      style={styles.outlineButton}
                      onClick={limpiarFiltrosVentas}
                    >
                      Borrar Filtros
                    </button>
                  </div>
                </div>
                <div style={{ height: 20 }} />
                <div style={styles.paymonTotalWrap}>
                  <span style={styles.paymonTotalLabel}>
                    Total de ventas: {formatearMoneda(resumenVentasVista.montoTotal)}
                  </span>
                </div>
                <div style={{ height: 20 }} />
                <div style={styles.box}>
  <div style={styles.pageHeaderSmall}>
    <div>
      <h3 style={{ margin: 0 }}>Historial de ventas</h3>
    </div>
    <div style={styles.headerActions}>
      <span style={styles.recordsBadge}>
        {ventasFiltradas.length} registros
      </span>
      {["SUPER_ADMIN","ADMIN"].includes(rolActual) && (
        <>
          <button
            type="button"
            style={styles.outlineButton}
            disabled={eliminandoPruebas || ventasFiltradas.length === 0}
            onClick={() =>
              setVentasSeleccionadasBorrar(
                ventasSeleccionadasBorrar.length === ventasFiltradas.length
                  ? []
                  : ventasFiltradas.map((v) => Number(v.id))
              )
            }
          >
            {ventasSeleccionadasBorrar.length === ventasFiltradas.length && ventasFiltradas.length > 0
              ? "Quitar selección"
              : "Seleccionar todo"}
          </button>
          <button
            type="button"
            style={{...styles.deleteIconButton,padding:"7px 9px",minWidth:40,fontSize:16,lineHeight:1}}
            disabled={eliminandoPruebas || ventasSeleccionadasBorrar.length === 0}
            onClick={eliminarVentasSeleccionadas}
            title={`Eliminar ${ventasSeleccionadasBorrar.length} venta(s) seleccionada(s)`}
            aria-label="Eliminar ventas seleccionadas"
          >
            🗑️ {ventasSeleccionadasBorrar.length}
          </button>
        </>
      )}
      <button
        type="button"
        style={styles.exportButton}
        onClick={exportarVentasExcel}
      >
        Exportar
      </button>
    </div>
  </div>
                  {ventasFiltradas.length === 0 ? (
                    <p>No hay ventas para los filtros seleccionados.</p>
                  ) : (
                    <div style={styles.tableWrap}>
                      <table style={styles.table}>
                        <thead>
                          <tr>
                            {["SUPER_ADMIN","ADMIN"].includes(rolActual) && (
                              <th style={styles.th}>Seleccionar</th>
                            )}
                            <th style={styles.th}>Orden No</th>
                            <th style={styles.th}>Productos vendidos</th>
                            <th style={styles.th}>Cliente</th>
                            <th style={styles.th}>Operador</th>
                            <th style={styles.th}>Ubicación</th>
                            <th style={styles.th}>Fecha de Consumo</th>
                            <th style={styles.th}>Fecha de Pago</th>
                            <th style={styles.th}>Fecha de Creación</th>
                            <th style={styles.th}>Hora compra</th>
                            <th style={styles.th}>Total</th>
                            <th style={styles.th}>Estado</th>
                            <th style={styles.th}>Forma Pago</th>
                            <th style={styles.th}>Tipo orden</th>
                            <th style={styles.th}>Acciones</th>
                          </tr>
                        </thead>
                        <tbody>
                          {ventasFiltradas.map((v) => (
                            <tr key={v.id}>
                              {["SUPER_ADMIN","ADMIN"].includes(rolActual) && (
                                <td style={styles.td}>
                                  <input
                                    type="checkbox"
                                    checked={ventasSeleccionadasBorrar.includes(Number(v.id))}
                                    onChange={(e) =>
                                      alternarSeleccionId(setVentasSeleccionadasBorrar, v.id, e.target.checked)
                                    }
                                    aria-label={`Seleccionar venta ${v.id}`}
                                  />
                                </td>
                              )}
                              <td style={styles.td}>#{v.id}</td>
                              <td style={{...styles.td, minWidth: 210, maxWidth: 320, whiteSpace: "normal"}}>
                                {Array.isArray(v.items) && v.items.length > 0
                                  ? v.items.map((item, index) => (
                                      <div key={`${v.id}-producto-${item.id || item.producto_id || index}`}>
                                        {Number(item.cantidad || 0)} × {item.producto_nombre || item.nombre || "Producto"}
                                      </div>
                                    ))
                                  : "Sin detalle registrado"}
                              </td>
                              <td style={styles.td}>{v.alumno_nombre}</td>
                              <td style={styles.td}>
                                {v.operador_visual ||
                                  v.operador_nombre ||
                                  v.operador_correo ||
                                  "Sistema"}
                              </td>
                              <td style={styles.td}>
                                {normalizarUbicacionFrontend(
                                  v.ubicacion_visual || v.ubicacion || "PRINCIPAL",
                                  institucionActivaId
                                )}
                              </td>
                              <td style={styles.td}>{formatearSoloFecha(v.fecha_base)}</td>
                              <td style={styles.td}>{formatearSoloFecha(v.fecha_base)}</td>
                              <td style={styles.td}>{formatearSoloFecha(v.fecha_base)}</td>
                              <td style={styles.td}>{formatearSoloHora(v.fecha_base)}</td>
                              <td style={styles.td}>{formatearMoneda(v.total)}</td>
                              <td style={styles.td}>
                                <span style={styles.badgeDelivered}>Entregada</span>
                              </td>
                              <td style={styles.td}>{v.metodo_visual}</td>
                              <td style={styles.td}>Normal</td>
                              <td style={styles.td}>
                                <div style={{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"}}>
                                  {["SUPER_ADMIN","ADMIN"].includes(rolActual) &&
                                    ["EFECTIVO","TRANSFERENCIA"].includes(
                                      String(v.metodo_pago || "").trim().toUpperCase()
                                    ) && (
                                    <button
                                      type="button"
                                      style={{
                                        border: "1px solid #b45309",
                                        background: "#fffbeb",
                                        color: "#92400e",
                                        borderRadius: 7,
                                        padding: "8px 11px",
                                        fontWeight: 700,
                                        cursor: "pointer",
                                        whiteSpace: "nowrap",
                                      }}
                                      onClick={() => corregirFormaPagoVenta(v)}
                                      title={`Corregir forma de pago de la orden #${v.id}`}
                                    >
                                      ⇄ Corregir pago
                                    </button>
                                  )}
                                <button
                                  type="button"
                                  style={{
                                    border: "1px solid #1d4ed8",
                                    background: "#eff6ff",
                                    color: "#1d4ed8",
                                    borderRadius: 7,
                                    padding: "8px 11px",
                                    fontWeight: 700,
                                    cursor: "pointer",
                                    whiteSpace: "nowrap",
                                  }}
                                  onClick={() => reimprimirTicketVenta(v)}
                                  title={`Reimprimir ticket de la orden #${v.id}`}
                                >
                                  🖨 Reimprimir
                                </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            )}
          </>
        )}
        {vista === "reportes" && (
          <>
            <div style={styles.pageHeader}>
              <div>
                <h1 style={styles.dashboardTitle}>Reportes</h1>
                <p style={styles.dashboardSubtitle}>
                  Resumen de recargas, ventas, saldo y comportamiento del sistema
                </p>
              </div>
              <button
                style={styles.refreshButton}
                onClick={() => {
                  cargarResumen();
                  cargarRecargas();
                  cargarVentas();
                  cargarAlumnos();
                  cargarProductos();
                }}
              >
                Refrescar
              </button>
            </div>
            <div style={styles.grid}>
              <div style={styles.box}>
                <h3>Total recargas</h3>
                <p>{formatearMoneda(reporteResumen.totalRecargas)}</p>
              </div>
              <div style={styles.box}>
                <h3>Total ventas</h3>
                <p>{formatearMoneda(reporteResumen.totalVentas)}</p>
              </div>
              <div style={styles.box}>
                <h3>Ventas efectivo</h3>
                <p>{formatearMoneda(reporteResumen.ventasEfectivo)}</p>
              </div>
              <div style={styles.box}>
                <h3>Ventas transferencia</h3>
                <p>{formatearMoneda(reporteResumen.ventasTransferencia)}</p>
              </div>
              <div style={styles.box}>
                <h3>Ventas por recarga</h3>
                <p>{formatearMoneda(reporteResumen.ventasRecarga)}</p>
              </div>
              <div style={styles.box}>
                <h3>Saldo total alumnos</h3>
                <p>{formatearMoneda(reporteResumen.saldoTotalAlumnos)}</p>
              </div>
            </div>
            <div style={{ height: 20 }} />
            <div style={styles.twoColumn}>
              <div style={styles.box}>
                <h3>Últimas recargas</h3>
                {recargas.length === 0 ? (
                  <p>No hay pagos registrados.</p>
                ) : (
                  <div style={styles.tableWrap}>
                    <table style={styles.table}>
                      <thead>
                        <tr>
                          <th style={styles.th}>Alumno</th>
                          <th style={styles.th}>Monto</th>
                          <th style={styles.th}>Método</th>
                        </tr>
                      </thead>
                      <tbody>
                        {recargas.slice(0, 10).map((r) => (
                          <tr key={r.id}>
                            <td style={styles.td}>
                              {`${r.nombres || ""} ${r.apellidos || ""}`.trim() || "-"}
                            </td>
                            <td style={styles.td}>{formatearMoneda(r.monto)}</td>
                            <td style={styles.td}>{r.metodo_pago || "-"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
              <div style={styles.box}>
                <h3>Últimas ventas</h3>
                {ventas.length === 0 ? (
                  <p>No hay ventas registradas.</p>
                ) : (
                  <div style={styles.tableWrap}>
                    <table style={styles.table}>
                      <thead>
                        <tr>
                          <th style={styles.th}>Método</th>
                          <th style={styles.th}>Total</th>
                          <th style={styles.th}>Alumno</th>
                        </tr>
                      </thead>
                      <tbody>
                        {ventas.slice(0, 10).map((v) => {
                          const alumno = alumnos.find(
                            (a) => String(a.id) === String(v.alumno_id)
                          );
                          return (
                            <tr key={v.id}>
                              <td style={styles.td}>
                                {v.metodo_pago === "SALDO" ? "RECARGA" : v.metodo_pago}
                              </td>
                              <td style={styles.td}>{formatearMoneda(v.total)}</td>
                              <td style={styles.td}>
                                {alumno ? obtenerNombreAlumno(alumno) : v.alumno_id || "-"}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
        {vista === "galeria_productos" && ["ADMIN","SUPER_ADMIN"].includes(rolActual) && (
          <div>
            <div style={styles.pageHeader}>
              <div><h1 style={styles.dashboardTitle}>Galería de Productos</h1><p style={{margin:"6px 0 0",color:"#64748b"}}>1. Escoge el producto cargado para la venta. 2. Escoge una imagen. 3. Presiona Guardar imagen.</p></div>
              <div style={styles.headerActions}>
                <input ref={inputGaleriaFotoRef} type="file" accept="image/jpeg,image/png,image/webp" style={{display:"none"}} onChange={(e)=>{const f=e.target.files?.[0];if(f)subirFotoGaleria(f);e.target.value="";}} />
                <button type="button" style={styles.secondaryButton} onClick={()=>inputGaleriaFotoRef.current?.click()}>＋ Agregar foto</button>
              </div>
            </div>
            <div
              style={{
                ...styles.box,
                marginBottom:16,
                border:"2px solid #2563eb",
                background:"#eff6ff",
              }}
            >
              <div style={{fontWeight:900,fontSize:17,marginBottom:8}}>
                Producto de la base al que vas a poner la imagen
              </div>

              <select
                value={productoGaleriaSeleccionadoId}
                onChange={(e)=>{
                  setProductoGaleriaSeleccionadoId(e.target.value);
                  setImagenGaleriaSeleccionada(null);
                }}
                style={styles.input}
              >
                <option value="">
                  Selecciona un producto existente ({productosActivos.length} cargados)...
                </option>
                {productosActivos
                  .slice()
                  .sort((a,b)=>String(a.nombre||"").localeCompare(String(b.nombre||"")))
                  .map((producto)=>(
                    <option key={producto.id} value={producto.id}>
                      {producto.nombre}
                      {producto.codigo ? ` · ${producto.codigo}` : ""}
                      {Number.isFinite(Number(producto.precio))
                        ? ` · $${Number(producto.precio).toFixed(2)}`
                        : ""}
                    </option>
                  ))}
              </select>

              <div style={{marginTop:7,fontSize:12,color:"#475569"}}>
                Aquí aparecen los mismos productos activos que usa Nueva Orden.
                Selecciona uno y después elige una foto abajo.
              </div>

              {productoGaleriaSeleccionadoId && (() => {
                const productoSeleccionado = productosActivos.find(
                  (producto) =>
                    Number(producto.id) === Number(productoGaleriaSeleccionadoId)
                );

                return productoSeleccionado ? (
                  <div
                    style={{
                      marginTop:10,
                      display:"flex",
                      gap:10,
                      alignItems:"center",
                      background:"#fff",
                      borderRadius:10,
                      padding:8,
                    }}
                  >
                    {productoSeleccionado.imagen ? (
                      <img
                        src={productoSeleccionado.imagen}
                        alt={productoSeleccionado.nombre}
                        style={{
                          width:54,
                          height:54,
                          objectFit:"cover",
                          borderRadius:8,
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          width:54,
                          height:54,
                          borderRadius:8,
                          background:"#e2e8f0",
                          display:"grid",
                          placeItems:"center",
                          fontSize:10,
                          textAlign:"center",
                          color:"#64748b",
                        }}
                      >
                        Sin imagen
                      </div>
                    )}
                    <div>
                      <div style={{fontWeight:900}}>
                        {productoSeleccionado.nombre}
                      </div>
                      <div style={{fontSize:12,color:"#64748b"}}>
                        {productoSeleccionado.imagen
                          ? "Ya tiene imagen. Puedes reemplazarla."
                          : "Todavía no tiene imagen."}
                      </div>
                    </div>
                  </div>
                ) : null;
              })()}
            </div>

            <div style={{...styles.box,marginBottom:16}}>
              <div style={{display:"grid",gridTemplateColumns:esPantallaCompacta?"1fr":"minmax(0,1fr) 240px",gap:10}}>
                <input value={galeriaBusqueda} onChange={(e)=>setGaleriaBusqueda(e.target.value)} placeholder="Buscar imagen: hamburguesa, bolón, jugo..." style={styles.input}/>
                <select value={galeriaCategoria} onChange={(e)=>setGaleriaCategoria(e.target.value)} style={styles.input}>
                  <option value="TODAS">Todas las categorías</option>
                  {[...new Set(GALERIA_PRODUCTOS_BASE.map((f)=>f.categoria))].map((categoria)=><option key={categoria} value={categoria}>{categoria}</option>)}
                </select>
              </div>
              <div style={{marginTop:8,fontSize:12,color:"#64748b"}}>{GALERIA_PRODUCTOS_BASE.length} imágenes base organizadas por categoría. Fotos propias: JPG, JPEG, PNG o WEBP · máximo 2 MB · recomendado 600 × 600 px (1:1).</div>
            </div>



            {(productoGaleriaSeleccionadoId || imagenGaleriaSeleccionada) && (
              <div
                style={{
                  ...styles.box,
                  marginBottom:16,
                  border:"2px solid #16a34a",
                  background:"#f0fdf4",
                }}
              >
                <div
                  style={{
                    display:"grid",
                    gridTemplateColumns:esPantallaCompacta
                      ?"1fr"
                      :"minmax(0,1fr) minmax(0,1fr) auto",
                    gap:12,
                    alignItems:"center",
                  }}
                >
                  <div>
                    <div style={{fontSize:12,color:"#64748b",marginBottom:4}}>
                      Producto seleccionado
                    </div>
                    <div style={{fontWeight:900}}>
                      {productosActivos.find(
                        (producto)=>Number(producto.id)===Number(productoGaleriaSeleccionadoId)
                      )?.nombre || "Ninguno"}
                    </div>
                  </div>

                  <div>
                    <div style={{fontSize:12,color:"#64748b",marginBottom:4}}>
                      Imagen seleccionada
                    </div>
                    <div style={{display:"flex",alignItems:"center",gap:8}}>
                      {imagenGaleriaSeleccionada?.imagen && (
                        <img
                          src={imagenGaleriaSeleccionada.imagen}
                          alt={imagenGaleriaSeleccionada.nombre || "Imagen seleccionada"}
                          style={{
                            width:54,
                            height:54,
                            objectFit:"cover",
                            borderRadius:8,
                            background:"#fff",
                          }}
                        />
                      )}
                      <strong>
                        {imagenGaleriaSeleccionada?.nombre || "Ninguna"}
                      </strong>
                    </div>
                  </div>

                  <button
                    type="button"
                    style={{
                      ...styles.button,
                      minWidth:170,
                      padding:"12px 18px",
                    }}
                    disabled={
                      !productoGaleriaSeleccionadoId ||
                      !imagenGaleriaSeleccionada?.imagen ||
                      asignandoImagenGaleria
                    }
                    onClick={asignarImagenGaleriaAProducto}
                  >
                    {asignandoImagenGaleria ? "Guardando..." : "Guardar imagen"}
                  </button>
                </div>
              </div>
            )}

            <div style={{display:"grid",gridTemplateColumns:esPantallaCompacta?"repeat(2,minmax(0,1fr))":"repeat(5,minmax(0,1fr))",gap:12}}>
              {[...GALERIA_PRODUCTOS_BASE,...galeriaProductos]
                .filter((f)=>galeriaCategoria==="TODAS"||String(f.categoria||"PERSONALIZADAS")===galeriaCategoria)
                .filter((f)=>!galeriaBusqueda.trim()||String(f.nombre||"").toLowerCase().includes(galeriaBusqueda.trim().toLowerCase()))
                .map((foto)=>(
                <div
                  key={`${foto.base?"b":"p"}-${foto.id}`}
                  onClick={()=>setImagenGaleriaSeleccionada(foto)}
                  style={{
                    background:"#fff",
                    border:
                      imagenGaleriaSeleccionada?.id===foto.id &&
                      Boolean(imagenGaleriaSeleccionada?.base)===Boolean(foto.base)
                        ?"3px solid #2563eb"
                        :"1px solid #e5e7eb",
                    borderRadius:14,
                    padding:10,
                    boxShadow:"0 6px 16px rgba(15,23,42,.06)",
                    cursor:"pointer",
                    position:"relative",
                  }}
                >
                  {imagenGaleriaSeleccionada?.id===foto.id &&
                    Boolean(imagenGaleriaSeleccionada?.base)===Boolean(foto.base) && (
                    <div
                      style={{
                        position:"absolute",
                        top:8,
                        right:8,
                        zIndex:2,
                        background:"#2563eb",
                        color:"#fff",
                        borderRadius:999,
                        padding:"4px 8px",
                        fontSize:11,
                        fontWeight:900,
                      }}
                    >
                      ✓ Seleccionada
                    </div>
                  )}

                  <img
                    src={foto.imagen}
                    alt={foto.nombre}
                    style={{
                      width:"100%",
                      aspectRatio:"1 / 1",
                      objectFit:"cover",
                      borderRadius:10,
                      background:"#f8fafc",
                    }}
                  />

                  <div style={{fontWeight:900,fontSize:13,marginTop:8,textAlign:"center"}}>
                    {foto.nombre}
                  </div>
                  <div style={{fontSize:11,color:"#64748b",textAlign:"center",marginTop:2}}>
                    {foto.categoria || "Personalizadas"}
                  </div>

                  {!foto.base && (
                    <button
                      type="button"
                      title="Eliminar foto de la galería"
                      onClick={(e)=>{
                        e.stopPropagation();
                        eliminarFotoGaleria(foto);
                      }}
                      style={{...styles.deleteIconButton,width:"100%",marginTop:6}}
                    >
                      🗑️
                    </button>
                  )}
                </div>
              ))}
            </div>
            {cargandoGaleria && <p>Cargando galería...</p>}
          </div>
        )}

        {vista === "configuracion" &&
          ["ADMIN", "SUPER_ADMIN"].includes(rolActual) && (
          <ConfiguracionModulo
            API_URL={API_URL}
            usuario={usuario}
            institucion={institucionActiva}
            institucionId={institucionActivaId}
            onCerrarSesion={cerrarSesion}
            puede={puede}
          />
        )}
              </main>
    </div>
  );
}
const styles = {
  page: {
    minHeight: "100vh",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "#eef2f7",
    fontFamily: "Arial, sans-serif",
    padding: "20px",
    boxSizing: "border-box",
  },
  loginCard: {
    width: "100%",
    maxWidth: "420px",
    background: "#fff",
    padding: "32px",
    borderRadius: "18px",
    boxShadow: "0 10px 30px rgba(0,0,0,0.08)",
    boxSizing: "border-box",
  },
  title: {
    margin: 0,
    marginBottom: "8px",
    fontSize: "32px",
    textAlign: "center",
    color: "#1d4ed8",
  },
  subtitle: {
    marginTop: 0,
    marginBottom: "24px",
    textAlign: "center",
    color: "#555",
  },
  appShell: {
    minHeight: "100vh",
    width: "100%",
    display: "grid",
    gridTemplateColumns: "270px minmax(0, 1fr)",
    background: "#f3f4f6",
    fontFamily: "Arial, sans-serif",
  },
  sidebar: {
    background: "#1e3a8a",
    color: "#fff",
    padding: "22px 20px",
    display: "flex",
    flexDirection: "column",
    justifyContent: "space-between",
    gap: "20px",
    minHeight: "100vh",
    boxSizing: "border-box",
    position: "sticky",
    top: 0,
  },
  logo: {
    margin: 0,
    marginBottom: "16px",
    fontSize: "22px",
  },
  institucionBadge: {
    background: "rgba(255,255,255,0.12)",
    border: "1px solid rgba(255,255,255,0.15)",
    borderRadius: "12px",
    padding: "12px",
    marginBottom: "18px",
  },
  institucionLabel: {
    display: "block",
    fontSize: "12px",
    color: "#cbd5e1",
    marginBottom: "6px",
  },
  institucionName: {
    display: "block",
    fontSize: "14px",
    lineHeight: 1.35,
  },
  menuButton: {
    width: "100%",
    background: "transparent",
    color: "#fff",
    border: "none",
    textAlign: "left",
    padding: "13px 12px",
    borderRadius: "12px",
    cursor: "pointer",
    fontSize: "17px",
    marginBottom: "8px",
  },
  menuButtonActive: {
    width: "100%",
    background: "#3b82f6",
    color: "#fff",
    border: "2px solid #93c5fd",
    textAlign: "left",
    padding: "13px 12px",
    borderRadius: "12px",
    cursor: "pointer",
    fontSize: "17px",
    marginBottom: "8px",
  },
  logoutButton: {
    width: "100%",
    padding: "15px",
    borderRadius: "12px",
    border: "none",
    background: "#dc2626",
    color: "#fff",
    fontSize: "17px",
    cursor: "pointer",
  },
  main: {
    width: "100%",
    minWidth: 0,
    padding: "34px 36px",
    boxSizing: "border-box",
  },
  pageHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: "20px",
    marginBottom: "24px",
    flexWrap: "wrap",
  },
  pageHeaderSmall: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "16px",
    marginBottom: "16px",
    flexWrap: "wrap",
  },
  dashboardTitle: {
    marginTop: 0,
    marginBottom: "10px",
    color: "#111827",
    fontSize: "52px",
    lineHeight: 1.05,
  },
  dashboardSubtitle: {
    color: "#6b7280",
    margin: 0,
    fontSize: "18px",
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
    gap: "20px",
    width: "100%",
  },
  gridMini: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
    gap: "14px",
    width: "100%",
  },
  twoColumn: {
    display: "grid",
    gridTemplateColumns: "minmax(320px, 420px) minmax(0, 1fr)",
    gap: "20px",
    width: "100%",
    alignItems: "start",
  },
  twoColumnWide: {
    display: "grid",
    gridTemplateColumns: "minmax(360px, 520px) minmax(0, 1fr)",
    gap: "20px",
    width: "100%",
    alignItems: "start",
  },
  accountLayout: {
    display: "grid",
    gridTemplateColumns: "minmax(320px, 420px) minmax(320px, 1fr)",
    gap: "20px",
    width: "100%",
    alignItems: "start",
  },
  box: {
    background: "#fff",
    borderRadius: "18px",
    padding: "24px",
    boxShadow: "0 8px 20px rgba(0,0,0,0.06)",
    boxSizing: "border-box",
    minWidth: 0,
  },
  form: {
    display: "flex",
    flexDirection: "column",
    gap: "14px",
  },
  label: {
    fontSize: "14px",
    color: "#374151",
    fontWeight: "bold",
    marginBottom: "-4px",
  },
  input: {
    width: "100%",
    padding: "14px",
    borderRadius: "10px",
    border: "1px solid #d1d5db",
    fontSize: "16px",
    background: "#fff",
    boxSizing: "border-box",
  },
  searchInput: {
    padding: "12px 14px",
    borderRadius: "10px",
    border: "1px solid #d1d5db",
    fontSize: "14px",
    background: "#fff",
    minWidth: "200px",
    boxSizing: "border-box",
  },
  select: {
    padding: "12px 14px",
    borderRadius: "10px",
    border: "1px solid #d1d5db",
    fontSize: "14px",
    background: "#fff",
    minWidth: "150px",
    boxSizing: "border-box",
  },
  button: {
    padding: "14px",
    borderRadius: "10px",
    border: "none",
    background: "#2563eb",
    color: "#fff",
    fontSize: "16px",
    cursor: "pointer",
  },
  outlineButton: {
    padding: "14px",
    borderRadius: "10px",
    border: "1px solid #2563eb",
    background: "#fff",
    color: "#1d4ed8",
    fontSize: "16px",
    cursor: "pointer",
  },
  secondaryButton: {
    padding: "14px",
    borderRadius: "10px",
    border: "none",
    background: "#0f766e",
    color: "#fff",
    fontSize: "16px",
    cursor: "pointer",
  },
  smallDangerButton: {
    padding: "10px 12px",
    borderRadius: "10px",
    border: "none",
    background: "#dc2626",
    color: "#fff",
    fontSize: "14px",
    cursor: "pointer",
  },
  cancelButton: {
    padding: "14px",
    borderRadius: "10px",
    border: "none",
    background: "#6b7280",
    color: "#fff",
    fontSize: "16px",
    cursor: "pointer",
  },
  refreshButton: {
    padding: "12px 18px",
    borderRadius: "10px",
    border: "none",
    background: "#0f766e",
    color: "#fff",
    cursor: "pointer",
    fontSize: "16px",
  },
  headerActions: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    flexWrap: "wrap",
  },
  tableWrap: {
    width: "100%",
    overflowX: "auto",
  },
  table: {
    width: "100%",
    borderCollapse: "collapse",
    minWidth: "980px",
  },
  th: {
    textAlign: "left",
    borderBottom: "1px solid #e5e7eb",
    padding: "12px",
    fontSize: "14px",
    background: "#f8fafc",
    whiteSpace: "nowrap",
  },
  td: {
    borderBottom: "1px solid #f1f5f9",
    padding: "12px",
    fontSize: "14px",
    verticalAlign: "middle",
    whiteSpace: "nowrap",
  },
  message: {
    marginTop: "16px",
    textAlign: "center",
    color: "#b91c1c",
  },
  filterLabel: {
    fontSize: "14px",
    color: "#6b7280",
    fontWeight: "normal",
  },
  infoBox: {
    background: "#eff6ff",
    border: "1px solid #bfdbfe",
    color: "#1e3a8a",
    borderRadius: "12px",
    padding: "12px 14px",
    fontSize: "14px",
  },
  itemVentaCard: {
    border: "1px solid #e5e7eb",
    borderRadius: "12px",
    padding: "12px",
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    background: "#f8fafc",
  },
  itemVentaResumen: {
    display: "flex",
    justifyContent: "space-between",
    gap: "10px",
    fontSize: "14px",
    color: "#374151",
    flexWrap: "wrap",
  },
  totalVentaBox: {
    background: "#eff6ff",
    border: "1px solid #bfdbfe",
    color: "#1e3a8a",
    borderRadius: "12px",
    padding: "14px",
    fontSize: "18px",
    fontWeight: "bold",
  },
  badgeActive: {
    display: "inline-block",
    padding: "6px 10px",
    borderRadius: "999px",
    background: "#dcfce7",
    color: "#166534",
    fontSize: "12px",
    fontWeight: "bold",
  },
  badgeInactive: {
    display: "inline-block",
    padding: "6px 10px",
    borderRadius: "999px",
    background: "#fee2e2",
    color: "#991b1b",
    fontSize: "12px",
    fontWeight: "bold",
  },
  badgeNormal: {
    display: "inline-block",
    padding: "6px 10px",
    borderRadius: "999px",
    background: "#dbeafe",
    color: "#1d4ed8",
    fontSize: "12px",
    fontWeight: "bold",
  },
  badgeBajo: {
    display: "inline-block",
    padding: "6px 10px",
    borderRadius: "999px",
    background: "#fef3c7",
    color: "#92400e",
    fontSize: "12px",
    fontWeight: "bold",
  },
  badgeAgotado: {
    display: "inline-block",
    padding: "6px 10px",
    borderRadius: "999px",
    background: "#fee2e2",
    color: "#991b1b",
    fontSize: "12px",
    fontWeight: "bold",
  },
  badgeDelivered: {
    display: "inline-block",
    padding: "6px 10px",
    borderRadius: "999px",
    background: "#d1fae5",
    color: "#065f46",
    fontSize: "12px",
    fontWeight: "bold",
  },
  editIconButton: {
    border: "none",
    background: "#2563eb",
    color: "#fff",
    width: "40px",
    height: "40px",
    borderRadius: "10px",
    cursor: "pointer",
    fontSize: "16px",
  },
  deleteIconButton: {
    border: "none",
    background: "#dc2626",
    color: "#fff",
    width: "40px",
    height: "40px",
    borderRadius: "10px",
    cursor: "pointer",
    fontSize: "16px",
  },
  restoreIconButton: {
    border: "none",
    background: "#16a34a",
    color: "#fff",
    width: "40px",
    height: "40px",
    borderRadius: "10px",
    cursor: "pointer",
    fontSize: "16px",
  },
  disabledIconButton: {
    border: "none",
    background: "#cbd5e1",
    color: "#fff",
    width: "40px",
    height: "40px",
    borderRadius: "10px",
    cursor: "not-allowed",
    fontSize: "16px",
  },
  ventasTabs: {
    display: "flex",
    gap: "12px",
    marginBottom: "20px",
    flexWrap: "wrap",
  },
  ventasTab: {
    padding: "12px 18px",
    borderRadius: "12px",
    border: "1px solid #cbd5e1",
    background: "#fff",
    color: "#334155",
    fontSize: "15px",
    cursor: "pointer",
  },
  ventasTabActive: {
    padding: "12px 18px",
    borderRadius: "12px",
    border: "1px solid #1d4ed8",
    background: "#2563eb",
    color: "#fff",
    fontSize: "15px",
    cursor: "pointer",
  },
  filtersGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
    gap: "16px",
    width: "100%",
  },
  filterField: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
  },
  filterFieldWide: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    gridColumn: "span 2",
  },
  filterLabelTop: {
    fontSize: "14px",
    color: "#334155",
    fontWeight: "bold",
  },
  filterButtons: {
    display: "flex",
    gap: "12px",
    marginTop: "18px",
    flexWrap: "wrap",
  },
  summaryCard: {
    background: "#f8fafc",
    border: "1px solid #e2e8f0",
    borderRadius: "14px",
    padding: "16px",
    display: "flex",
    flexDirection: "column",
    gap: "8px",
  },
  summaryLabel: {
    fontSize: "13px",
    color: "#64748b",
  },
  summaryValue: {
    fontSize: "24px",
    color: "#0f172a",
  },
  summaryPaymonBox: {
    background: "#fff",
    borderRadius: "18px",
    padding: "20px",
    boxShadow: "0 8px 20px rgba(0,0,0,0.06)",
    boxSizing: "border-box",
    minWidth: 0,
    border: "1px solid #e5e7eb",
  },
  summaryPaymonLabel: {
    display: "block",
    fontSize: "14px",
    color: "#64748b",
    marginBottom: "8px",
  },
  summaryPaymonValue: {
    display: "block",
    fontSize: "28px",
    color: "#1e3a8a",
    fontWeight: "bold",
  },
  recordsBadge: {
    display: "inline-block",
    padding: "8px 12px",
    borderRadius: "999px",
    background: "#e0e7ff",
    color: "#3730a3",
    fontSize: "13px",
    fontWeight: "bold",
  },
  filtersGridPaymon: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
    gap: "16px",
    width: "100%",
  },
  paymonTotalWrap: {
    marginBottom: "8px",
  },
  paymonTotalLabel: {
  display: "inline-block",
  fontSize: "18px",
  color: "#1d4ed8",
  fontWeight: "500",
},
subMenu: {
  marginLeft: 10,
  display: "flex",
  flexDirection: "column",
  gap: 6,
},
subMenuButton: {
  padding: "8px 10px",
  border: "none",
  background: "#e5e7eb",
  borderRadius: 8,
  cursor: "pointer",
  textAlign: "left",
  fontSize: 14,
},
card: {
  background: "#fff",
  borderRadius: "18px",
  padding: "24px",
  boxShadow: "0 8px 20px rgba(0,0,0,0.06)",
  boxSizing: "border-box",
  minWidth: 0,
},
reporteHeader: {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  marginBottom: 20,
  flexWrap: "wrap",
  gap: 12,
},
filtrosRow: {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
  gap: "16px",
  width: "100%",
  alignItems: "end",
},
filterGroup: {
  display: "flex",
  flexDirection: "column",
  gap: 6,
},
filterActions: {
  display: "flex",
  alignItems: "flex-end",
  gap: 10,
  flexWrap: "wrap",
  marginTop: 16,
},
reportToolbar: {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: 12,
  marginTop: 16,
  flexWrap: "wrap",
},
exportButton: {
  padding: "12px 18px",
  borderRadius: "10px",
  border: "1px solid #166534",
  background: "#fff",
  color: "#166534",
  cursor: "pointer",
  fontSize: "16px",
  fontWeight: "bold",
},
emptyState: {
  padding: "18px",
  textAlign: "center",
  background: "#f8fafc",
  border: "1px solid #e2e8f0",
  borderRadius: 10,
  color: "#64748b",
},
tableHeaderProductos: {
  display: "grid",
  gridTemplateColumns: "1.8fr 0.9fr 1.1fr 1.7fr 1.2fr 0.8fr 1.1fr",
  gap: 12,
  padding: "12px 14px",
  background: "#dbe7ff",
  borderRadius: 10,
  fontWeight: 700,
  color: "#334155",
  marginBottom: 10,
},
rowTablaProductos: {
  display: "grid",
  gridTemplateColumns: "1.8fr 0.9fr 1.1fr 1.7fr 1.2fr 0.8fr 1.1fr",
  gap: 12,
  padding: "12px 14px",
  borderBottom: "1px solid #e2e8f0",
  alignItems: "center",
},
tableHeaderProductosDia: {
  display: "grid",
  gridTemplateColumns: "2fr 1.2fr repeat(7, 1fr)",
  gap: 12,
  padding: "12px 14px",
  background: "#dbe7ff",
  borderRadius: 10,
  fontWeight: 700,
  color: "#334155",
  marginBottom: 10,
  minWidth: "1100px",
},
rowTablaProductosDia: {
  display: "grid",
  gridTemplateColumns: "2fr 1.2fr repeat(7, 1fr)",
  gap: 12,
  padding: "12px 14px",
  borderBottom: "1px solid #e2e8f0",
  alignItems: "center",
  minWidth: "1100px",
},
moveIconButton: {
  border: "none",
  background: "#d97706",
  color: "#fff",
  width: "40px",
  height: "40px",
  borderRadius: "10px",
  cursor: "pointer",
  fontSize: "16px",
},
smallDarkButton: {
  border: "none",
  background: "#7f1d1d",
  color: "#fff",
  width: "40px",
  height: "40px",
  borderRadius: "10px",
  cursor: "pointer",
  fontSize: "16px",
},
saveIconButton: {
  border: "none",
  background: "#1d4ed8",
  color: "#fff",
  width: "40px",
  height: "40px",
  borderRadius: "10px",
  cursor: "pointer",
  fontSize: "16px",
},
viewIconButton: {
  border: "none",
  background: "#059669",
  color: "#fff",
  width: "40px",
  height: "40px",
  borderRadius: "10px",
  cursor: "pointer",
  fontSize: "16px",
},
subMenuButtonActive: {
  padding: "8px 10px",
  border: "none",
  background: "#3b82f6",
  color: "#fff",
  borderRadius: 8,
  cursor: "pointer",
  textAlign: "left",
  fontSize: 14,
},
};
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
// CONSERVA LINEA APP ACTUAL - AJUSTE RECARGAS FECHA
