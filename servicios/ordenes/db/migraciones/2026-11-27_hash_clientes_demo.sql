-- Migración para la base YA desplegada (Entrega 1 se cargó con un hash de ejemplo no válido).
-- Deja la contraseña Demo2026! a los 3 clientes de prueba.
UPDATE tienda.clientes
   SET password_hash = '$2b$10$J76zSaDhlsYfLFcNYqcHt.j7DDya.gEpHv6HdWN/aiTbfUUwDwQ3C'
 WHERE email IN ('mariana.lopez@correo.mx', 'jorge.ramirez@correo.mx', 'fernanda.garza@correo.mx');
