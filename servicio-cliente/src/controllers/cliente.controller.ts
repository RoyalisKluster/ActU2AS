import { Cliente } from "../models/cliente.model.ts";
import {
  parsePositiveId,
  validateCreateCliente,
  validateUpdateCliente,
} from "../security/cliente.validator.ts";

export const obtenerClientes = async () => {
  return Cliente.findAll();
};

export const obtenerClienteID = async (rawId: unknown) => {
  const id = parsePositiveId(rawId);
  const cliente = await Cliente.findByPk(id);
  if (!cliente) {
    throw Error("Cliente no encontrado");
  }
  return cliente;
};

export const crearCliente = async (data: unknown) => {
  const sanitized = validateCreateCliente(data);
  return await Cliente.create(sanitized);
};

export const actualizarClienteID = async (rawId: unknown, data: unknown, partial = false) => {
  const id = parsePositiveId(rawId);
  const sanitized = validateUpdateCliente(data, partial);
  const cliente = await Cliente.findByPk(id);
  if (!cliente) {
    throw Error("Cliente no encontrado");
  }
  await cliente.update(sanitized);
  return cliente;
};

export const eliminarCliente = async (rawId: unknown) => {
  const id = parsePositiveId(rawId);
  const cliente = await Cliente.findByPk(id);
  if (!cliente) {
    throw Error("Cliente no encontrado");
  }
  await cliente.destroy();
  return { mensaje: "Eliminado correctamente" };
};
