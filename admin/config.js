// Configuración PUBLICA de SCOOBY.
// Usa el proyecto de Supabase de ALEXVAL, pero NO sus tablas ni su bucket.
// La protección real está en las políticas RLS y en scooby_catalogo_administradores.
// Nunca pongas contraseñas, sb_secret_ ni service_role aquí.
const SUPABASE_URL = "https://wwamrosmrcjnlsaagdyg.supabase.co";
const SUPABASE_KEY = "sb_publishable_KGIVJ7X6-6HtagspP0se3Q_vr1l1UOR";
const TABLA_PRODUCTOS = "scooby_catalogo_productos";
const TABLA_ADMINISTRADORES = "scooby_catalogo_administradores";
const BUCKET_PRODUCTOS = "scooby-catalogo";
