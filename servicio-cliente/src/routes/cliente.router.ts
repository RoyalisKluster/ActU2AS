import type { FastifyInstance } from "fastify";
import {
  obtenerClientes,
  obtenerClienteID,
  crearCliente,
  actualizarClienteID,
  eliminarCliente,
} from "../controllers/cliente.controller";
import { requireRoles, verifyJwtHook } from "../middleware/jwt.middleware";

const ROLES_LECTURA = requireRoles("ADMINISTRADOR", "USUARIO");
const ROLES_ADMIN = requireRoles("ADMINISTRADOR");

export const clienteRouter = (app: FastifyInstance) => {
  app.addHook("onRequest", verifyJwtHook);

  app.get("/clientes", { preHandler: ROLES_LECTURA }, obtenerClientes);

  app.get("/clientes/:id", { preHandler: ROLES_LECTURA }, async (req, res) => {
    try {
      const { id } = req.params as any;
      return await obtenerClienteID(id);
    } catch (error: any) {
      const status = error?.message === "Cliente no encontrado" ? 404 : 400;
      res.code(status).send({ mensaje: error?.message ?? "Error al obtener el cliente" });
    }
  });

  app.post("/clientes", { preHandler: ROLES_ADMIN }, async (req, res) => {
    try {
      const cliente = req.body;
      return await crearCliente(cliente);
    } catch (error: any) {
      res.code(400).send({ mensaje: error?.message ?? "Error al crear el cliente" });
    }
  });

  const handleActualizar = (partial: boolean) => async (req: any, res: any) => {
    try {
      const { id } = req.params as any;
      const cliente = req.body;
      return await actualizarClienteID(id, cliente, partial);
    } catch (error: any) {
      const status = error?.message === "Cliente no encontrado" ? 404 : 400;
      res.code(status).send({ mensaje: error?.message ?? "Error al actualizar el cliente" });
    }
  };

  app.put("/clientes/:id", { preHandler: ROLES_ADMIN }, handleActualizar(false));
  app.patch("/clientes/:id", { preHandler: ROLES_ADMIN }, handleActualizar(true));

  app.delete("/clientes/:id", { preHandler: ROLES_ADMIN }, async (req, res) => {
    try {
      const { id } = req.params as any;
      return await eliminarCliente(id);
    } catch (error: any) {
      const status = error?.message === "Cliente no encontrado" ? 404 : 400;
      res.code(status).send({ mensaje: error?.message ?? "Error al eliminar el cliente" });
    }
  });
};
