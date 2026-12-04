using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DjRequests.Api.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddSolicitudHighlight : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "is_highlighted",
                table: "solicitudes",
                type: "boolean",
                nullable: false,
                defaultValue: false);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "is_highlighted",
                table: "solicitudes");
        }
    }
}
