using Microsoft.AspNetCore.Mvc;

namespace Backend.Controllers
{
    [ApiController]
    [Route("api/apps/public")]
    public class PublicController : ControllerBase
    {
        [HttpGet("prod/public-settings/by-id/{appId}")]
        public IActionResult GetPublicSettings(string appId)
        {
            return Ok(new
            {
                id = appId,
                public_settings = new
                {
                    auth_required = false,
                    allow_registration = true
                }
            });
        }
    }
}
