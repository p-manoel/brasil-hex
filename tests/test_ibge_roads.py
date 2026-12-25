"""State roads: which stretches count, and how a route's stretches are joined."""

from shapely.geometry import LineString

from pipeline.sources import ibge_roads


def test_only_state_roads_that_exist():
    assert ibge_roads.keep("Estadual/Distrital", "Construída") and ibge_roads.keep("Estadual/Distrital", "Desconhecida")
    assert not ibge_roads.keep("Estadual/Distrital", "Em construção")
    assert not ibge_roads.keep("Desconhecida", "Construída") and not ibge_roads.keep("Federal", "Construída")


def test_stretches_of_a_route_are_joined_and_surfaces_kept_apart():
    a, b, c = LineString([(0, 0), (1, 0)]), LineString([(1, 0), (2, 1)]), LineString([(2, 1), (3, 1)])
    assert ibge_roads.merged([(0, "SP-1", a), (0, "SP-1", b), (1, "SP-1", c), (0, float("nan"), c)]) == [
        [0, [[2, 1], [3, 1]]], [0, [[0, 0], [1, 0], [2, 1]]], [1, [[2, 1], [3, 1]]]]
