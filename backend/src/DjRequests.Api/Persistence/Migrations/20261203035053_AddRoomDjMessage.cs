using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DjRequests.Api.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddRoomDjMessage : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "dj_message",
                table: "salas",
                type: "character varying(300)",
                maxLength: 300,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "dj_message",
                table: "salas");
        }
    }
}
