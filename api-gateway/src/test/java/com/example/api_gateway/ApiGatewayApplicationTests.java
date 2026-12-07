package com.example.api_gateway;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest(properties = {
	"security.jwt.secret=Test_Jwt_Secret_Key_With_At_Least_32_Characters_1234",
	"security.auth.admin-password=TestAdminPassword123!",
	"security.auth.user-password=TestUserPassword123!"
})
class ApiGatewayApplicationTests {

	@Test
	void contextLoads() {
	}

}
