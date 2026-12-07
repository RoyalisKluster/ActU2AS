import { Controller, Get, Post, Patch, Delete, Param, Body, UseGuards, Req } from '@nestjs/common';
import { FacturaService } from '../../services/factura.service.js';
import { JwtAuthGuard, type AuthenticatedRequest } from '../../security/jwt-auth.guard.js';
import { Roles } from '../../security/roles.decorator.js';
import { RolesGuard } from '../../security/roles.guard.js';

@Controller('facturas')
@UseGuards(JwtAuthGuard, RolesGuard)
export class FacturaController {
    constructor(private readonly facturaService: FacturaService ){}

    @Get()
    @Roles('ADMINISTRADOR', 'USUARIO')
    listar(){
        return this.facturaService.listar();
    }

    @Get(':codigo')
    @Roles('ADMINISTRADOR', 'USUARIO')
    consultar(@Param('codigo') codigo: string){
        return this.facturaService.consultar(codigo);
    }

    @Post()
    @Roles('ADMINISTRADOR', 'USUARIO')
    crear(@Body() data: unknown, @Req() req: AuthenticatedRequest){
        return this.facturaService.crear(data, req.authHeader);
    }

    @Patch(':codigo')
    @Roles('ADMINISTRADOR')
    actualizar(@Param('codigo') codigo: string, @Body() data: unknown) {
        return this.facturaService.actualizar(codigo, data);
    }

    @Delete(':codigo')
    @Roles('ADMINISTRADOR')
    eliminar(@Param('codigo') codigo: string) {
        return this.facturaService.eliminar(codigo);
    }

    @Post(':codigo/detalles')
    @Roles('ADMINISTRADOR', 'USUARIO')
    agregarDetalle(
        @Param('codigo') codigo: string,
        @Body() data: unknown,
        @Req() req: AuthenticatedRequest,
    ) {
        return this.facturaService.agregarDetalle(codigo, data, req.authHeader);
    }

    @Patch(':codigo/detalles/:codigoDetalle')
    @Roles('ADMINISTRADOR')
    actualizarDetalle(
        @Param('codigo') codigo: string,
        @Param('codigoDetalle') codigoDetalle: string,
        @Body() data: unknown
    ) {
        return this.facturaService.actualizarDetalle(codigo, Number(codigoDetalle), data);
    }

    @Delete(':codigo/detalles/:codigoDetalle')
    @Roles('ADMINISTRADOR')
    eliminarDetalle(@Param('codigo') codigo:string,@Param('codigoDetalle')codigoDetalle: string){
        return this.facturaService.eliminarDetalle(codigo,Number(codigoDetalle));
    }
}
